import { create } from "zustand"
import type { OpenCodeEvent } from "@/lib/events"
import type { SessionDto, SessionStatusDto, SessionStatus } from "@/lib/types"
import { readJSON, writeJSON } from "@/lib/storage"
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

const LS_SESSIONS = "p4oc.sessions"
const cachedSessions = readJSON<SessionDto[]>(LS_SESSIONS, [])

let persistTimer: ReturnType<typeof setTimeout> | null = null
function schedulePersist(sessions: SessionDto[]) {
  if (persistTimer) clearTimeout(persistTimer)
  persistTimer = setTimeout(() => writeJSON(LS_SESSIONS, sessions), 800)
}

export const useSessionStore = create<SessionStore>((set) => ({
  sessions: cachedSessions,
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
      let sessions: SessionDto[]
      let statuses: Record<string, SessionStatusDto>
      if (workspace) {
        ;[sessions, statuses] = await Promise.all([
          api.listSessions(workspace, { roots: true, limit: 100 }),
          api.getSessionStatuses(workspace),
        ])
      } else {
        const projects = await api.listProjects()
        const dirs = projects.map((p) => p.worktree).filter((d): d is string => Boolean(d))
        const allCalls = [
          api.listSessions(null, { roots: true, limit: 100 }).catch(() => [] as SessionDto[]),
          ...dirs.map((d) => api.listSessions(d, { roots: true, limit: 100 }).catch(() => [] as SessionDto[])),
        ]
        const results = await Promise.all(allCalls)
        const sessionMap = new Map<string, SessionDto>()
        for (const batch of results) {
          for (const s of batch) sessionMap.set(s.id, s)
        }
        sessions = [...sessionMap.values()]
        const statusResults = await Promise.all(
          dirs.map((d) => api.getSessionStatuses(d).catch(() => ({} as Record<string, SessionStatusDto>))),
        )
        statuses = statusResults.reduce((acc, st) => Object.assign(acc, st), {} as Record<string, SessionStatusDto>)
      }
      const sorted = sessions.sort((a, b) => (b.time.updated ?? b.time.created) - (a.time.updated ?? a.time.created))
      set({ sessions: sorted, statuses, loading: false })
      schedulePersist(sorted)
    } catch (e) {
      set({ error: e instanceof Error ? e.message : String(e), loading: false })
    }
  },
  applyEvent: (event) => {
    const ws = useConnectionStore.getState().workspace ?? null
    const inScope = (dir: string | null): boolean => ws === null || dir === ws
    switch (event.type) {
      case "session.created":
        if (!inScope(event.directory)) return
        set((s) => {
          const sessions = [event.session, ...s.sessions].filter((v, i, a) => a.findIndex((x) => x.id === v.id) === i)
          schedulePersist(sessions)
          return { sessions }
        })
        break
      case "session.updated":
        if (!inScope(event.directory)) return
        set((s) => {
          const sessions = s.sessions.map((x) => (x.id === event.session.id ? event.session : x))
          schedulePersist(sessions)
          return { sessions }
        })
        break
      case "session.deleted":
        if (!inScope(event.directory)) return
        set((s) => {
          const sessions = s.sessions.filter((x) => x.id !== event.session.id)
          schedulePersist(sessions)
          return { sessions }
        })
        break
      case "session.status":
        if (!inScope(event.directory)) return
        set((s) => ({ statuses: { ...s.statuses, [event.sessionID]: event.status } }))
        break
      case "session.idle":
        if (!inScope(event.directory)) return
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
