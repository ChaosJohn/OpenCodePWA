import { useEffect, useState } from "react"
import { selectTodos, useTodoStore } from "@/store/todos"
import { StatusDot, type DotKind } from "@/components/tui"
import type { TodoDto } from "@/lib/types"

function dotFor(status: TodoDto["status"]): DotKind {
  switch (status) {
    case "in_progress":
      return "busy"
    case "completed":
      return "idle"
    case "cancelled":
      return "muted"
    default:
      return "input"
  }
}

function priorityRank(p: TodoDto["priority"]): number {
  return p === "high" ? 0 : p === "medium" ? 1 : 2
}

export function TodoPanel({ sessionId }: { sessionId: string }) {
  const todos = useTodoStore((s) => selectTodos(sessionId, s.todos))
  const loading = useTodoStore((s) => s.loading[sessionId] ?? false)
  const load = useTodoStore((s) => s.load)
  const [open, setOpen] = useState(false)

  useEffect(() => {
    if (sessionId) void load(sessionId)
  }, [sessionId, load])

  if (todos.length === 0 && !loading) return null

  const ordered = [...todos].sort((a, b) => priorityRank(a.priority) - priorityRank(b.priority))
  const done = todos.filter((t) => t.status === "completed").length

  return (
    <div className="oc-panel oc-todo-panel" style={{ margin: "0", flex: "0 0 auto" }}>
      <button
        onClick={() => setOpen((v) => !v)}
        className="oc-row"
        style={{ width: "100%", padding: "var(--oc-space-2) var(--oc-space-3)", gap: "var(--oc-space-3)", justifyContent: "space-between" }}
        aria-expanded={open}
      >
        <span className="oc-row" style={{ gap: "var(--oc-space-2)" }}>
          <strong>Todos</strong>
          <span className="oc-muted" style={{ fontSize: 11 }}>{done}/{todos.length}</span>
        </span>
        <span className="oc-muted">{open ? "−" : "+"}</span>
      </button>
      {open ? (
        <ul style={{ listStyle: "none", margin: 0, padding: 0, borderTop: "1px solid var(--oc-border)", maxHeight: "40vh", overflow: "auto" }}>
          {ordered.map((t) => (
            <li key={t.id} className="oc-row" style={{ padding: "var(--oc-space-1) var(--oc-space-3)", gap: "var(--oc-space-2)", alignItems: "flex-start" }}>
              <span style={{ marginTop: 4 }}><StatusDot kind={dotFor(t.status)} /></span>
              <span style={{ flex: 1, textDecoration: t.status === "completed" || t.status === "cancelled" ? "line-through" : "none", color: t.status === "cancelled" ? "var(--oc-text-muted)" : "inherit" }}>
                {t.content}
              </span>
              <span className="oc-muted" style={{ fontSize: 10, textTransform: "uppercase" }}>{t.priority}</span>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  )
}
