import { create } from "zustand"
import type { OpenCodeEvent } from "@/lib/events"
import type { SessionDto, SessionStatusDto, SessionStatus } from "@/lib/types"
import { useConnectionStore } from "./connection"

export interface SessionWithStatus {
  session: SessionDto
  status: SessionStatus | null
}

interface SessionStore {
  sessions: SessionDto[]
  statuses: Record<string, SessionStatusDto>
  loading: boolean
  error: string | null
  refresh: () => Promise<void>
  applyEvent: (event: OpenCodeEvent) => void
  _subscribed: boolean
}

function toStatus(dto: SessionStatusDto | undefined): SessionStatus | null {
  if (!dto) return null
  if (dto.type === "idle") return { type: "idle" }
  if (dto.type === "busy") return { type: "busy" }
  if (dto.type === "retry") return { type: "retry", attempt: dto.attempt ?? 0, message: dto.message ?? "", next: dto.next ?? 0 }
  return { type: "idle" }
}

export const useSessionStore = create<SessionStore>((set) => ({
  sessions: [],
  statuses: {},
  loading: false,
  error: null,
  _subscribed: false,
  refresh: async () => {
    const api = useConnectionStore.getState().api
    const workspace = useConnectionStore.getState().workspace ?? null
    if (!api) return
    set({ loading: true, error: null })
    try {
      const [sessions, statuses] = await Promise.all([
        api.listSessions(workspace, {}),
        api.getSessionStatuses(workspace),
      ])
      set({ sessions, statuses, loading: false })
    } catch (e) {
      set({ error: e instanceof Error ? e.message : String(e), loading: false })
    }
  },
  applyEvent: (event) => {
    switch (event.type) {
      case "session.created":
        set((s) => ({ sessions: [event.session, ...s.sessions].filter((v, i, a) => a.findIndex((x) => x.id === v.id) === i) }))
        break
      case "session.updated":
        set((s) => ({ sessions: s.sessions.map((x) => (x.id === event.session.id ? event.session : x)) }))
        break
      case "session.deleted":
        set((s) => ({ sessions: s.sessions.filter((x) => x.id !== event.session.id) }))
        break
      case "session.status":
        set((s) => ({ statuses: { ...s.statuses, [event.sessionID]: event.status } }))
        break
      case "session.idle":
        set((s) => ({ statuses: { ...s.statuses, [event.sessionID]: { type: "idle" } } }))
        break
      default:
        break
    }
  },
}))

export function subscribeSessionStore(): void {
  if (useSessionStore.getState()._subscribed) return
  useSessionStore.setState({ _subscribed: true })
  useConnectionStore.getState()._attachSink({ onEvent: (e) => useSessionStore.getState().applyEvent(e) })
}

export function selectSessionStatus(sessionId: string, statuses: Record<string, SessionStatusDto>): SessionStatus | null {
  return toStatus(statuses[sessionId])
}
