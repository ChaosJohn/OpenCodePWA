import { create } from "zustand"
import type { OpenCodeEvent } from "@/lib/events"
import type { QuestionRequestDto } from "@/lib/types"
import { useConnectionStore } from "./connection"

interface QuestionStore {
  pending: Record<string, QuestionRequestDto[]>
  load: (sessionId: string) => Promise<void>
  applyEvent: (event: OpenCodeEvent) => void
  reply: (requestId: string, answers: string[][]) => Promise<void>
  reject: (requestId: string) => Promise<void>
  _subscribed: boolean
}

export const useQuestionStore = create<QuestionStore>((set, get) => ({
  pending: {},
  _subscribed: false,
  load: async (sessionId) => {
    const api = useConnectionStore.getState().api
    const workspace = useConnectionStore.getState().workspace ?? null
    if (!api) return
    try {
      const all = await api.listPendingQuestions(workspace)
      const forSession = all.filter((q) => q.sessionID === sessionId)
      set((s) => ({ pending: { ...s.pending, [sessionId]: forSession } }))
    } catch {
      /* ignore */
    }
  },
  applyEvent: (event) => {
    if (event.type === "question.asked") {
      const req = event.request
      if (!req || !req.id || !req.sessionID) return
      set((s) => {
        const list = s.pending[req.sessionID] ?? []
        if (list.some((q) => q.id === req.id)) return s
        return { pending: { ...s.pending, [req.sessionID]: [...list, req] } }
      })
    } else if (event.type === "question.replied" || event.type === "question.rejected") {
      const sid = event.sessionID
      const rid = event.requestID
      set((s) => {
        const list = s.pending[sid] ?? []
        const next = list.filter((q) => q.id !== rid)
        return { pending: { ...s.pending, [sid]: next } }
      })
    }
  },
  reply: async (requestId, answers) => {
    const api = useConnectionStore.getState().api
    const workspace = useConnectionStore.getState().workspace ?? null
    if (!api) return
    try {
      await api.replyQuestion(requestId, answers, workspace)
      const state = get().pending
      for (const [sid, list] of Object.entries(state)) {
        if (list.some((q) => q.id === requestId)) {
          set((s) => ({ pending: { ...s.pending, [sid]: list.filter((q) => q.id !== requestId) } }))
        }
      }
    } catch {
      /* ignore */
    }
  },
  reject: async (requestId) => {
    const api = useConnectionStore.getState().api
    const workspace = useConnectionStore.getState().workspace ?? null
    if (!api) return
    try {
      await api.rejectQuestion(requestId, workspace)
      const state = get().pending
      for (const [sid, list] of Object.entries(state)) {
        if (list.some((q) => q.id === requestId)) {
          set((s) => ({ pending: { ...s.pending, [sid]: list.filter((q) => q.id !== requestId) } }))
        }
      }
    } catch {
      /* ignore */
    }
  },
}))

export function subscribeQuestionStore(): void {
  if (useQuestionStore.getState()._subscribed) return
  useQuestionStore.setState({ _subscribed: true })
  useConnectionStore.getState()._attachSink({ onEvent: (e) => useQuestionStore.getState().applyEvent(e) })
}
