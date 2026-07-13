import { create } from "zustand"
import type { OpenCodeEvent } from "@/lib/events"
import type { MessageInfoDto, MessageWrapperDto, PartDto, PartInputDto, SendMessageRequest } from "@/lib/types"
import { useConnectionStore } from "./connection"
import { useSettingsStore } from "./settings"

interface ChatStore {
  messages: Record<string, MessageWrapperDto[]>
  cursors: Record<string, string | undefined>
  loadedAll: Record<string, boolean>
  loadingOlder: Record<string, boolean>
  loading: Record<string, boolean>
  error: Record<string, string | null>
  sending: Record<string, boolean>
  load: (sessionId: string) => Promise<void>
  loadOlder: (sessionId: string) => Promise<void>
  send: (sessionId: string, text: string, opts?: { agent?: string; providerID?: string; modelID?: string; files?: { name: string; url: string }[] }) => Promise<void>
  abort: (sessionId: string) => Promise<void>
  applyEvent: (event: OpenCodeEvent) => void
  _subscribed: boolean
}

function emptySession(): MessageWrapperDto[] {
  return []
}

function upsertMessage(list: MessageWrapperDto[], msg: MessageWrapperDto): MessageWrapperDto[] {
  const idx = list.findIndex((m) => m.info.id === msg.info.id)
  if (idx === -1) return [...list, msg]
  const next = list.slice()
  next[idx] = msg
  return next
}

function removeMessage(list: MessageWrapperDto[], messageID: string): MessageWrapperDto[] {
  return list.filter((m) => m.info.id !== messageID)
}

function updatePart(list: MessageWrapperDto[], messageID: string, part: PartDto): MessageWrapperDto[] {
  return list.map((m) => {
    if (m.info.id !== messageID) return m
    const idx = m.parts.findIndex((p) => p.id === part.id)
    if (idx === -1) return { ...m, parts: [...m.parts, part] }
    const parts = m.parts.slice()
    parts[idx] = { ...parts[idx], ...part }
    return { ...m, parts }
  })
}

function removePart(list: MessageWrapperDto[], messageID: string, partID: string): MessageWrapperDto[] {
  return list.map((m) => (m.info.id === messageID ? { ...m, parts: m.parts.filter((p) => p.id !== partID) } : m))
}

function appendDelta(list: MessageWrapperDto[], messageID: string, partID: string, field: string, delta: string): MessageWrapperDto[] {
  return list.map((m) => {
    if (m.info.id !== messageID) return m
    let changed = false
    const parts = m.parts.map((p) => {
      if (p.id !== partID) return p
      if (field === "text") {
        changed = true
        return { ...p, text: (p.text ?? "") + delta }
      }
      if (p.state && (field === "output" || field === "raw" || field === "title" || field === "error")) {
        changed = true
        return { ...p, state: { ...p.state, [field]: (p.state[field as "output" | "raw" | "title" | "error"] ?? "") + delta } }
      }
      return p
    })
    if (!changed) {
      const idx = m.parts.findIndex((p) => p.id === partID)
      if (idx !== -1) {
        const target = m.parts[idx]
        const updated = { ...target, text: (target.text ?? "") + delta }
        const nparts = m.parts.slice()
        nparts[idx] = updated
        return { ...m, parts: nparts }
      }
    }
    return { ...m, parts }
  })
}

function genId(): string {
  return `web_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`
}

const LOAD_ALL_LIMIT = 10000

export const useChatStore = create<ChatStore>((set, get) => ({
  messages: {},
  cursors: {},
  loadedAll: {},
  loadingOlder: {},
  loading: {},
  error: {},
  sending: {},
  _subscribed: false,
  load: async (sessionId) => {
    const api = useConnectionStore.getState().api
    const workspace = useConnectionStore.getState().workspace ?? null
    if (!api) return
    const { loadAllMessages, initialMessageCount } = useSettingsStore.getState()
    const limit = loadAllMessages ? LOAD_ALL_LIMIT : Math.max(1, initialMessageCount)
    set((s) => ({ loading: { ...s.loading, [sessionId]: true }, error: { ...s.error, [sessionId]: null } }))
    try {
      const { messages, cursor } = await api.getMessages(sessionId, workspace, { limit })
      const asc = cursor ? [...messages].reverse() : messages
      set((s) => ({
        messages: { ...s.messages, [sessionId]: asc },
        cursors: { ...s.cursors, [sessionId]: cursor?.next },
        loadedAll: { ...s.loadedAll, [sessionId]: loadAllMessages || asc.length < limit },
        loading: { ...s.loading, [sessionId]: false },
      }))
    } catch (e) {
      set((s) => ({ error: { ...s.error, [sessionId]: e instanceof Error ? e.message : String(e) }, loading: { ...s.loading, [sessionId]: false } }))
    }
  },
  loadOlder: async (sessionId) => {
    const api = useConnectionStore.getState().api
    const workspace = useConnectionStore.getState().workspace ?? null
    if (!api) return
    if (get().loadedAll[sessionId]) return
    const { loadMoreCount } = useSettingsStore.getState()
    const pageSize = Math.max(1, loadMoreCount)
    const cur = get().cursors[sessionId]
    const current = get().messages[sessionId] ?? []
    set((s) => ({ loadingOlder: { ...s.loadingOlder, [sessionId]: true } }))
    try {
      if (cur) {
        const { messages, cursor } = await api.getMessages(sessionId, workspace, { cursor: cur, limit: pageSize })
        const asc = [...messages].reverse()
        const noNew = asc.length === 0 || asc.every((m) => current.some((c) => c.info.id === m.info.id))
        set((s) => ({
          messages: { ...s.messages, [sessionId]: [...asc, ...current] },
          cursors: { ...s.cursors, [sessionId]: cursor?.next },
          loadedAll: { ...s.loadedAll, [sessionId]: noNew || !cursor?.next },
          loadingOlder: { ...s.loadingOlder, [sessionId]: false },
        }))
      } else {
        const limit = current.length + pageSize
        const { messages } = await api.getMessages(sessionId, workspace, { limit })
        const existingIds = new Set(current.map((m) => m.info.id))
        const older = messages.filter((m) => !existingIds.has(m.info.id))
        const noMore = older.length === 0 || messages.length < limit
        set((s) => ({
          messages: { ...s.messages, [sessionId]: [...older, ...current] },
          loadedAll: { ...s.loadedAll, [sessionId]: noMore },
          loadingOlder: { ...s.loadingOlder, [sessionId]: false },
        }))
      }
    } catch (e) {
      set((s) => ({ error: { ...s.error, [sessionId]: e instanceof Error ? e.message : String(e) }, loadingOlder: { ...s.loadingOlder, [sessionId]: false } }))
    }
  },
  send: async (sessionId, text, opts) => {
    const api = useConnectionStore.getState().api
    const workspace = useConnectionStore.getState().workspace ?? null
    if (!api) return
    const parts: PartInputDto[] = [{ type: "text", text }]
    for (const f of opts?.files ?? []) {
      parts.push({ type: "file", filename: f.name, url: f.url, mime: "application/octet-stream" })
    }
    const body: SendMessageRequest = {
      parts,
      ...(opts?.agent ? { agent: opts.agent } : {}),
      ...(opts?.providerID && opts?.modelID ? { model: { providerID: opts.providerID, modelID: opts.modelID } } : {}),
    }
    set((s) => ({ sending: { ...s.sending, [sessionId]: true } }))
    try {
      await api.sendMessageAsync(sessionId, body, workspace)
    } catch (e) {
      set((s) => ({ error: { ...s.error, [sessionId]: e instanceof Error ? e.message : String(e) } }))
    } finally {
      set((s) => ({ sending: { ...s.sending, [sessionId]: false } }))
    }
  },
  abort: async (sessionId) => {
    const api = useConnectionStore.getState().api
    const workspace = useConnectionStore.getState().workspace ?? null
    if (!api) return
    try {
      await api.abortSession(sessionId, workspace)
    } catch (e) {
      set((s) => ({ error: { ...s.error, [sessionId]: e instanceof Error ? e.message : String(e) } }))
    }
  },
  applyEvent: (event) => {
    const sid = "sessionID" in event ? (event as { sessionID?: string | null }).sessionID ?? null : null
    switch (event.type) {
      case "message.updated": {
        const info = event.message as MessageInfoDto | undefined
        if (!info || !info.id || !info.sessionID) return
        const sidKey = info.sessionID
        set((s) => {
          const list = s.messages[sidKey] ?? emptySession()
          const idx = list.findIndex((m) => m.info.id === info.id)
          const msg: MessageWrapperDto = idx >= 0 ? { ...list[idx], info } : { info, parts: [] }
          return { messages: { ...s.messages, [sidKey]: upsertMessage(list, msg) } }
        })
        break
      }
      case "message.part.updated": {
        if (!event.part) return
        const sidKey = event.part.sessionID
        set((s) => {
          const list = s.messages[sidKey] ?? emptySession()
          return { messages: { ...s.messages, [sidKey]: updatePart(list, event.part.messageID, event.part) } }
        })
        break
      }
      case "message.part.delta": {
        if (!event.messageID) return
        set((s) => {
          const sidKey = event.sessionID ?? ""
          const list = s.messages[sidKey] ?? emptySession()
          return { messages: { ...s.messages, [sidKey]: appendDelta(list, event.messageID, event.partID, event.field, event.delta) } }
        })
        break
      }
      case "message.removed": {
        if (!sid) return
        set((s) => {
          const list = s.messages[sid] ?? emptySession()
          return { messages: { ...s.messages, [sid]: removeMessage(list, event.messageID) } }
        })
        break
      }
      case "message.part.removed": {
        if (!sid) return
        set((s) => {
          const list = s.messages[sid] ?? emptySession()
          return { messages: { ...s.messages, [sid]: removePart(list, event.messageID, event.partID) } }
        })
        break
      }
      default:
        break
    }
  },
}))

export function subscribeChatStore(): void {
  if (useChatStore.getState()._subscribed) return
  useChatStore.setState({ _subscribed: true })
  useConnectionStore.getState()._attachSink({ onEvent: (e) => useChatStore.getState().applyEvent(e) })
}

export function newLocalMessageId(): string {
  return genId()
}
