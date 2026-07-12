import { create } from "zustand"
import { OpenCodeApi, type ConnectionConfig } from "@/lib/api"
import { OpenCodeSseClient, type SseConnectionState } from "@/lib/sse"
import { readJSON, writeJSON } from "@/lib/storage"
import { getSettings } from "@/store/settings"
import type { HealthResponse } from "@/lib/types"

const LS_CONFIG = "p4oc.connection"
const LS_WORKSPACE = "p4oc.workspace"

export interface ConnectionStatus {
  state: "disconnected" | "connecting" | "connected" | "error"
  message?: string
}

interface EventSink {
  onEvent: (event: import("@/lib/events").OpenCodeEvent) => void
}

export interface ConnectionStore {
  config: ConnectionConfig | null
  workspace: string | null
  health: HealthResponse | null
  status: ConnectionStatus
  sseState: SseConnectionState
  api: OpenCodeApi | null
  connect: (config: ConnectionConfig, workspace?: string | null) => Promise<void>
  disconnect: () => void
  reconnect: () => void
  setWorkspace: (directory: string | null) => void
  forget: () => void
  _attachSink: (sink: EventSink) => void
  _sinks: Set<EventSink>
}

let sseClient: OpenCodeSseClient | null = null

function persistConfig(config: ConnectionConfig) {
  writeJSON(LS_CONFIG, config)
}
function persistWorkspace(dir: string | null) {
  if (dir) localStorage.setItem(LS_WORKSPACE, dir)
  else localStorage.removeItem(LS_WORKSPACE)
}

export const useConnectionStore = create<ConnectionStore>((set, get) => ({
  config: readJSON<ConnectionConfig | null>(LS_CONFIG, null),
  workspace: localStorage.getItem(LS_WORKSPACE),
  health: null,
  status: { state: "disconnected" },
  sseState: "disconnected",
  api: null,
  _sinks: new Set(),
  _attachSink: (sink) => {
    get()._sinks.add(sink)
  },
  connect: async (config, workspace) => {
    const api = new OpenCodeApi(config)
    set({ config, api, status: { state: "connecting" } })
    try {
      const health = await api.health()
      if (!health.healthy) throw new Error("Server reports unhealthy")
      const ws = workspace !== undefined ? workspace : get().workspace ?? null
      set({ health, workspace: ws, status: { state: "connected" } })
      persistConfig(config)
      persistWorkspace(ws)
      sseClient?.disconnect()
      sseClient = new OpenCodeSseClient(
        config,
        {
          onEvent: (event) => {
            for (const sink of get()._sinks) sink.onEvent(event)
          },
          onStateChange: (state, info) => set({ sseState: state, status: { state: state === "connected" ? "connected" : state === "connecting" ? "connecting" : "disconnected", message: info } }),
        },
        () => {
          const { autoReconnect, reconnectTimeout } = getSettings()
          return { autoReconnect, reconnectTimeoutMs: reconnectTimeout * 1000 }
        },
      )
      sseClient.connect()
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e)
      set({ status: { state: "error", message }, health: null })
      throw e
    }
  },
  disconnect: () => {
    sseClient?.disconnect()
    sseClient = null
    set({ status: { state: "disconnected" }, sseState: "disconnected" })
  },
  reconnect: () => {
    const { config, workspace, connect } = get()
    if (config) void connect(config, workspace)
  },
  setWorkspace: (directory) => {
    set({ workspace: directory })
    persistWorkspace(directory)
    get().reconnect()
  },
  forget: () => {
    sseClient?.disconnect()
    sseClient = null
    localStorage.removeItem(LS_CONFIG)
    localStorage.removeItem(LS_WORKSPACE)
    set({ config: null, api: null, workspace: null, health: null, status: { state: "disconnected" }, sseState: "disconnected" })
  },
}))

export function getApi(): OpenCodeApi | null {
  return useConnectionStore.getState().api
}
export function getWorkspace(): string | null {
  return useConnectionStore.getState().workspace ?? null
}
