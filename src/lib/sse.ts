import { fetchEventSource, type EventSourceMessage } from "@microsoft/fetch-event-source"
import { parseEvent, type OpenCodeEvent } from "./events"
import type { ConnectionConfig } from "./api"
import { PROXY_PREFIX, proxyHeaders, shouldProxy } from "./proxy"

export type SseConnectionState = "disconnected" | "connecting" | "connected" | "error"

export interface SseHandlers {
  onEvent: (event: OpenCodeEvent) => void
  onStateChange: (state: SseConnectionState, info?: string) => void
}

export interface SseReconnectPolicy {
  autoReconnect: boolean
  reconnectTimeoutMs: number
}

const MAX_CONSECUTIVE_ERRORS = 15

export class OpenCodeSseClient {
  private ctrl: AbortController | null = null
  private generation = 0
  private consecutiveErrors = 0
  private active = false
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null
  private readonly handlers: SseHandlers
  private readonly config: ConnectionConfig
  private readonly getPolicy: () => SseReconnectPolicy

  constructor(config: ConnectionConfig, handlers: SseHandlers, policy: () => SseReconnectPolicy) {
    this.config = config
    this.handlers = handlers
    this.getPolicy = policy
  }

  private get target(): string {
    return this.config.url.replace(/\/+$/, "")
  }

  private get useProxy(): boolean {
    return shouldProxy(this.target)
  }

  private get url(): string {
    return this.useProxy ? `${PROXY_PREFIX}/global/event` : `${this.target}/global/event`
  }

  private get authHeader(): string {
    return `Basic ${btoa(`opencode:${this.config.password}`)}`
  }

  private get extraHeaders(): Record<string, string> {
    return this.useProxy ? proxyHeaders(this.target) : {}
  }

  private scheduleReconnect(gen: number): void {
    const { autoReconnect, reconnectTimeoutMs } = this.getPolicy()
    if (!autoReconnect) {
      this.handlers.onStateChange("disconnected", "auto-reconnect disabled")
      this.active = false
      return
    }
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null
      if (!this.isActive(gen)) return
      this.start(gen)
    }, reconnectTimeoutMs)
  }

  private start(gen: number): void {
    this.handlers.onStateChange("connecting")
    const ctrl = new AbortController()
    this.ctrl = ctrl

    void fetchEventSource(this.url, {
      method: "GET",
      headers: { Authorization: this.authHeader, Accept: "text/event-stream", ...this.extraHeaders },
      signal: ctrl.signal,
      openWhenHidden: true,
      onopen: async (res: Response) => {
        if (!res.ok || !res.headers.get("content-type")?.includes("text/event-stream")) {
          throw new Error(`SSE open failed: HTTP ${res.status}`)
        }
        if (!this.isActive(gen)) return
        this.consecutiveErrors = 0
        this.handlers.onStateChange("connected")
      },
      onmessage: (msg: EventSourceMessage) => {
        if (!this.isActive(gen)) return
        if (!msg.data) return
        const event = parseEvent(msg.data)
        if (event) this.handlers.onEvent(event)
      },
      onclose: () => {
        if (!this.isActive(gen)) return
        this.consecutiveErrors += 1
        if (this.consecutiveErrors >= MAX_CONSECUTIVE_ERRORS) {
          this.handlers.onStateChange("disconnected", `stream closed after ${this.consecutiveErrors} errors`)
          this.active = false
          return
        }
        this.scheduleReconnect(gen)
        throw new Error("oc-stop-retry")
      },
      onerror: (err: unknown) => {
        if (!this.isActive(gen)) throw err
        this.consecutiveErrors += 1
        const message = err instanceof Error ? err.message : String(err)
        if (this.consecutiveErrors >= MAX_CONSECUTIVE_ERRORS) {
          this.handlers.onStateChange("disconnected", message)
          this.active = false
          throw err
        }
        this.handlers.onStateChange("error", message)
        this.scheduleReconnect(gen)
        throw new Error("oc-stop-retry")
      },
    })
      .catch((err) => {
        if (!this.isActive(gen)) return
        if (err instanceof Error && err.message === "oc-stop-retry") return
        this.handlers.onStateChange("disconnected", err instanceof Error ? err.message : String(err))
      })
      .finally(() => {
        if (this.isActive(gen)) this.handlers.onStateChange("disconnected")
      })
  }

  connect(): void {
    if (this.active) return
    this.active = true
    this.consecutiveErrors = 0
    this.start(++this.generation)
  }

  private isActive(gen: number): boolean {
    return this.active && gen === this.generation
  }

  disconnect(): void {
    this.active = false
    this.generation += 1
    if (this.reconnectTimer) { clearTimeout(this.reconnectTimer); this.reconnectTimer = null }
    this.ctrl?.abort()
    this.ctrl = null
    this.handlers.onStateChange("disconnected")
  }

  reconnect(): void {
    this.disconnect()
    this.connect()
  }
}
