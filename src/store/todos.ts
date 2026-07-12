import { create } from "zustand"
import type { OpenCodeEvent } from "@/lib/events"
import type { TodoDto } from "@/lib/types"
import { useConnectionStore } from "./connection"

interface TodoStore {
  todos: Record<string, TodoDto[]>
  loading: Record<string, boolean>
  load: (sessionId: string) => Promise<void>
  applyEvent: (event: OpenCodeEvent) => void
  _subscribed: boolean
}

export const useTodoStore = create<TodoStore>((set) => ({
  todos: {},
  loading: {},
  _subscribed: false,
  load: async (sessionId) => {
    const api = useConnectionStore.getState().api
    const workspace = useConnectionStore.getState().workspace ?? null
    if (!api) return
    set((s) => ({ loading: { ...s.loading, [sessionId]: true } }))
    try {
      const list = await api.getSessionTodos(sessionId, workspace)
      set((s) => ({ todos: { ...s.todos, [sessionId]: list ?? [] }, loading: { ...s.loading, [sessionId]: false } }))
    } catch {
      set((s) => ({ loading: { ...s.loading, [sessionId]: false } }))
    }
  },
  applyEvent: (event) => {
    if (event.type !== "todo.updated") return
    set((s) => ({ todos: { ...s.todos, [event.sessionID]: event.todos } }))
  },
}))

export function subscribeTodoStore(): void {
  if (useTodoStore.getState()._subscribed) return
  useTodoStore.setState({ _subscribed: true })
  useConnectionStore.getState()._attachSink({ onEvent: (e) => useTodoStore.getState().applyEvent(e) })
}

const EMPTY: TodoDto[] = []
export function selectTodos(sessionId: string, todos: Record<string, TodoDto[]>): TodoDto[] {
  return todos[sessionId] ?? EMPTY
}
