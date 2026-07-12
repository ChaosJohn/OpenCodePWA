import { useEffect, useState } from "react"
import { useNavigate, useParams } from "react-router-dom"
import { getApi, getWorkspace } from "@/store/connection"
import { useSessionStore } from "@/store/session"
import { Button, Empty, StatusDot, TopBar } from "@/components/tui"
import { IconBack, IconChat } from "@/components/tui/icons"
import type { SessionDto } from "@/lib/types"

function relativeTime(ts: number): string {
  const diff = Date.now() - ts
  if (diff < 60_000) return "just now"
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)}m ago`
  if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)}h ago`
  return `${Math.floor(diff / 86_400_000)}d ago`
}

export function SessionChildrenScreen() {
  const { id = "" } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const sessions = useSessionStore((s) => s.sessions)
  const parent = sessions.find((s) => s.id === id)
  const [children, setChildren] = useState<SessionDto[] | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const api = getApi()
    if (!api || !id) return
    api
      .getSessionChildren(id, getWorkspace())
      .then((c) => setChildren(c ?? []))
      .catch((e) => setError(e instanceof Error ? e.message : String(e)))
  }, [id])

  return (
    <>
      <TopBar
        left={
          <>
            <Button onClick={() => navigate("/sessions")} aria-label="Back"><IconBack /></Button>
            <Button onClick={() => navigate(`/chat/${id}`)} aria-label="Chat"><IconChat /></Button>
          </>
        }
        title={`Sub-sessions · ${parent?.title ?? id.slice(0, 8)}`}
      />
      <div className="oc-content">
        <p className="oc-muted" style={{ padding: "var(--oc-space-4)", fontSize: 12, margin: 0 }}>
          Child sessions forked by sub-agents. (Multi-tab sub-agent workspace is not yet implemented — these open in the main chat.)
        </p>
        {error ? <div className="oc-banner error" style={{ margin: "var(--oc-space-4)" }}>{error}</div> : null}
        {children === null ? (
          <Empty><StatusDot kind="busy" /> Loading…</Empty>
        ) : children.length === 0 ? (
          <Empty>No sub-sessions for this session.</Empty>
        ) : (
          <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>
            {children.map((s) => (
              <li key={s.id} style={{ borderBottom: "1px solid var(--oc-border)" }}>
                <div className="oc-row clickable" style={{ padding: "var(--oc-space-3) var(--oc-space-4)", gap: "var(--oc-space-3)" }} onClick={() => navigate(`/chat/${s.id}`)}>
                  <IconChat />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{s.title || <span className="oc-muted">(untitled)</span>}</div>
                    <div className="oc-muted" style={{ fontSize: 11 }}>{s.id.slice(0, 8)} · {relativeTime(s.time.updated ?? s.time.created)}</div>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  )
}
