import { useEffect, useRef, useState } from "react"
import { useNavigate } from "react-router-dom"
import { useConnectionStore } from "@/store/connection"
import { selectSessionStatus, useSessionStore } from "@/store/session"
import { getApi, getWorkspace } from "@/store/connection"
import { Button, Empty, StatusDot, TopBar, type DotKind } from "@/components/tui"
import { IconMore, IconPlus, IconRefresh } from "@/components/tui/icons"
import { Menu } from "@/components/tui/Menu"
import { PullToRefresh } from "@/components/PullToRefresh"
import type { SessionDto } from "@/lib/types"

let savedScrollTop = 0

function statusDot(state: { type: string } | null): DotKind {
  if (!state) return "muted"
  if (state.type === "busy") return "busy"
  if (state.type === "idle") return "idle"
  if (state.type === "retry") return "error"
  return "muted"
}

function relativeTime(ts: number): string {
  const diff = Date.now() - ts
  if (diff < 60_000) return "just now"
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)}m ago`
  if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)}h ago`
  return `${Math.floor(diff / 86_400_000)}d ago`
}

export function SessionsScreen() {
  const navigate = useNavigate()
  const refresh = useSessionStore((s) => s.refresh)
  const sessions = useSessionStore((s) => s.sessions)
  const statuses = useSessionStore((s) => s.statuses)
  const loading = useSessionStore((s) => s.loading)
  const error = useSessionStore((s) => s.error)
  const workspace = useConnectionStore((s) => s.workspace)
  const [creating, setCreating] = useState(false)
  const [renaming, setRenaming] = useState<{ id: string; title: string } | null>(null)
  const [spinning, setSpinning] = useState(false)
  const scrollerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    void refresh()
    const id = setInterval(() => void refresh(), 20_000)
    return () => clearInterval(id)
  }, [refresh, workspace])

  useEffect(() => {
    const el = scrollerRef.current
    if (!el) return
    el.scrollTop = savedScrollTop
    const onSave = () => { if (scrollerRef.current) savedScrollTop = scrollerRef.current.scrollTop }
    el.addEventListener("scroll", onSave, { passive: true })
    return () => {
      if (scrollerRef.current) savedScrollTop = scrollerRef.current.scrollTop
      el.removeEventListener("scroll", onSave)
    }
  }, [])

  async function onRefresh() {
    if (spinning) return
    setSpinning(true)
    try {
      await Promise.all([refresh(), new Promise((r) => setTimeout(r, 600))])
    } finally {
      setSpinning(false)
    }
  }

  async function createSession() {
    const api = getApi()
    if (!api) return
    setCreating(true)
    try {
      const s = await api.createSession(getWorkspace(), {})
      await refresh()
      navigate(`/chat/${s.id}`)
    } catch (e) {
      alert(e instanceof Error ? e.message : String(e))
    } finally {
      setCreating(false)
    }
  }

  async function rename(id: string, title: string) {
    const api = getApi()
    if (!api) return
    try {
      await api.updateSession(id, { title }, getWorkspace())
      await refresh()
    } catch (e) {
      alert(e instanceof Error ? e.message : String(e))
    }
  }

  async function remove(s: SessionDto) {
    const api = getApi()
    if (!api) return
    if (!confirm(`Delete session "${s.title || s.id}"?`)) return
    try {
      await api.deleteSession(s.id, getWorkspace())
      await refresh()
    } catch (e) {
      alert(e instanceof Error ? e.message : String(e))
    }
  }

  return (
    <>
      <TopBar
        title="Sessions"
        left={<span className="oc-muted" style={{ fontSize: 12, maxWidth: "40vw", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={workspace ?? "(global)"}>{workspace ?? "(global)"}</span>}
        right={
          <>
            <Button onClick={() => void onRefresh()} aria-label="Refresh"><IconRefresh className={spinning ? "oc-icon-spin" : ""} style={spinning ? { color: "var(--oc-primary)" } : undefined} /></Button>
            <Button variant="primary" onClick={() => void createSession()} disabled={creating} aria-label="New session"><IconPlus /></Button>
          </>
        }
      />
      <PullToRefresh onRefresh={onRefresh} containerRef={scrollerRef}>
        {error && <div className="oc-banner error" style={{ margin: "var(--oc-space-4)" }}>{error}</div>}
        {(() => {
          const top = sessions.filter((s) => !s.parentID)
          if (loading && top.length === 0) return <Empty><StatusDot kind="busy" /> Loading sessions…</Empty>
          if (top.length === 0) return <Empty>No sessions yet. Start a new one with <strong>+</strong>.</Empty>
          const showDir = workspace === null
          return (
            <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>
              {top.map((s) => {
                const st = selectSessionStatus(s.id, statuses)
                const segs = s.directory.split("/").filter(Boolean)
                const dirBase = segs[segs.length - 1] ?? "(root)"
                return (
                  <li key={s.id} style={{ borderBottom: "1px solid var(--oc-border)" }}>
                    <div className="oc-row clickable" style={{ padding: "var(--oc-space-3) var(--oc-space-4)", gap: "var(--oc-space-3)" }} onClick={() => navigate(`/chat/${s.id}`)}>
                      <StatusDot kind={statusDot(st)} title={st?.type ?? "unknown"} />
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{s.title || <span className="oc-muted">(untitled)</span>}</div>
                        <div className="oc-muted" style={{ fontSize: 11, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                          {showDir ? <span title={s.directory}>{dirBase}</span> : null}
                          {showDir ? " · " : null}
                          <span title={s.id}>{s.id.slice(0, 8)}</span>
                          {" · "}
                          {relativeTime(s.time.updated ?? s.time.created)}
                          {s.summary ? ` · +${s.summary.additions}/−${s.summary.deletions} (${s.summary.files} files)` : ""}
                        </div>
                      </div>
                      <Menu
                        trigger={<IconMore />}
                        items={[
                          { label: "Rename", onSelect: () => setRenaming({ id: s.id, title: s.title }) },
                          { label: "Delete", danger: true, onSelect: () => void remove(s) },
                        ]}
                      />
                    </div>
                  </li>
                )
              })}
            </ul>
          )
        })()}
      </PullToRefresh>
      {renaming && (
        <RenameModal
          initial={renaming.title}
          onCancel={() => setRenaming(null)}
          onSubmit={(title) => { const id = renaming.id; setRenaming(null); void rename(id, title) }}
        />
      )}
    </>
  )
}

function RenameModal({ initial, onSubmit, onCancel }: { initial: string; onSubmit: (title: string) => void; onCancel: () => void }) {
  const [title, setTitle] = useState(initial)
  return (
    <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.6)", display: "flex", alignItems: "center", justifyContent: "center", padding: "var(--oc-space-4)" }} onClick={onCancel}>
      <div className="oc-panel" style={{ width: "100%", maxWidth: 380, padding: "var(--oc-space-4)" }} onClick={(e) => e.stopPropagation()}>
        <strong style={{ display: "block", marginBottom: "var(--oc-space-3)" }}>Rename session</strong>
        <input value={title} onChange={(e) => setTitle(e.target.value)} autoFocus />
        <div className="oc-row" style={{ justifyContent: "flex-end", marginTop: "var(--oc-space-4)" }}>
          <Button onClick={onCancel}>Cancel</Button>
          <Button variant="primary" onClick={() => onSubmit(title)} disabled={!title.trim()}>Save</Button>
        </div>
      </div>
    </div>
  )
}
