import type { ConnectionConfig } from "./api"
import { PROXY_PREFIX, shouldProxy } from "./proxy"

export type PtyWsState = "connecting" | "open" | "closed" | "error"

export interface PtyWsHandlers {
  onState: (state: PtyWsState, info?: string) => void
  onData: (data: string) => void
}

function wsScheme(pageOrigin: string): string {
  return pageOrigin.startsWith("https") ? "wss" : "ws"
}

export class PtyWsClient {
  private ws: WebSocket | null = null
  private readonly handlers: PtyWsHandlers
  private readonly config: ConnectionConfig
  private readonly target: string

  constructor(config: ConnectionConfig, handlers: PtyWsHandlers) {
    this.config = config
    this.handlers = handlers
    this.target = config.url.replace(/\/+$/, "")
  }

  private get authValue(): string {
    return `Basic ${btoa(`opencode:${this.config.password}`)}`
  }

  connect(ptyId: string): void {
    this.disconnect()
    const useProxy = shouldProxy(this.target)
    const pageOrigin = window.location.origin
    let url: string
    if (useProxy) {
      const qp = new URLSearchParams({
        target: this.target,
        auth: this.authValue,
      })
      url = `${wsScheme(pageOrigin)}://${window.location.host}${PROXY_PREFIX}/pty/${encodeURIComponent(ptyId)}/connect?${qp.toString()}`
    } else {
      url = `${wsScheme(this.target)}://${this.target.replace(/^\w+:\/\//, "")}/pty/${encodeURIComponent(ptyId)}/connect`
    }
    console.log("[pty-ws] connecting", { useProxy, url: useProxy ? url.replace(/auth=[^&]+/, "auth=***") : url, target: this.target, pageOrigin })
    this.handlers.onState("connecting")
    const ws = new WebSocket(url)
    ws.binaryType = "arraybuffer"
    ws.onopen = () => this.handlers.onState("open")
    ws.onmessage = (ev) => {
      const d = ev.data
      if (typeof d === "string") this.handlers.onData(d)
      else if (d instanceof ArrayBuffer) this.handlers.onData(new TextDecoder().decode(d))
    }
    ws.onclose = () => this.handlers.onState("closed")
    ws.onerror = () => this.handlers.onState("error", "websocket error")
    this.ws = ws
  }

  send(data: string): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) this.ws.send(data)
  }

  disconnect(): void {
    if (this.ws) {
      this.ws.onopen = null
      this.ws.onmessage = null
      this.ws.onclose = null
      this.ws.onerror = null
      try { this.ws.close() } catch { /* ignore */ }
      this.ws = null
    }
    this.handlers.onState("closed")
  }
}
