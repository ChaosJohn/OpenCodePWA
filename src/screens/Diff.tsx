import { useEffect, useState, type CSSProperties } from "react"
import { useNavigate, useParams } from "react-router-dom"
import { getApi, getWorkspace } from "@/store/connection"
import { useSessionStore } from "@/store/session"
import { Button, Empty, StatusDot, TopBar } from "@/components/tui"
import { IconBack, IconChat, IconRefresh } from "@/components/tui/icons"
import { lineDiff, type DiffLine } from "@/lib/diff"
import type { FileDiffDto } from "@/lib/types"

function lineStyle(kind: DiffLine["kind"]): CSSProperties {
  if (kind === "add") return { background: "var(--oc-diff-added-bg)", color: "var(--oc-diff-added)" }
  if (kind === "del") return { background: "var(--oc-diff-removed-bg)", color: "var(--oc-diff-removed)" }
  return { background: "var(--oc-diff-context-bg)", color: "var(--oc-diff-context)" }
}

function DiffView({ d }: { d: FileDiffDto }) {
  const lines = lineDiff(d.before, d.after)
  return (
    <div style={{ border: "1px solid var(--oc-border)", marginBottom: "var(--oc-space-4)" }}>
      <div className="oc-row" style={{ padding: "var(--oc-space-2) var(--oc-space-3)", borderBottom: "1px solid var(--oc-border)", background: "var(--oc-bg-element)", gap: "var(--oc-space-3)" }}>
        <strong style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{d.file}</strong>
        <span className="oc-muted" style={{ fontSize: 11, marginLeft: "auto" }}>+{d.additions} −{d.deletions}</span>
      </div>
      <pre style={{ margin: 0, overflow: "auto", fontFamily: "var(--oc-mono)", fontSize: 12 }}>
        {lines.map((l, i) => (
          <div key={i} style={{ ...lineStyle(l.kind), padding: "0 8px", whiteSpace: "pre" }}>
            <span style={{ display: "inline-block", width: 16, color: "var(--oc-diff-line-number)" }}>{l.kind === "add" ? "+" : l.kind === "del" ? "−" : " "}</span>
            <span>{l.text}</span>
          </div>
        ))}
      </pre>
    </div>
  )
}

export function DiffScreen() {
  const { id = "" } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const sessions = useSessionStore((s) => s.sessions)
  const session = sessions.find((s) => s.id === id)
  const [diffs, setDiffs] = useState<FileDiffDto[] | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [open, setOpen] = useState<Set<string>>(new Set())

  useEffect(() => {
    const api = getApi()
    if (!api || !id) return
    setLoading(true)
    setError(null)
    api
      .getSessionDiff(id, getWorkspace())
      .then((d) => {
        setDiffs(d ?? [])
        setOpen(new Set((d ?? []).map((x) => x.file)))
      })
      .catch((e) => setError(e instanceof Error ? e.message : String(e)))
      .finally(() => setLoading(false))
  }, [id])

  const totals = diffs?.reduce((acc, d) => ({ add: acc.add + d.additions, del: acc.del + d.deletions }), { add: 0, del: 0 })

  return (
    <>
      <TopBar
        left={
          <>
            <Button onClick={() => navigate("/sessions")} aria-label="Back"><IconBack /></Button>
            <Button onClick={() => navigate(`/chat/${id}`)} aria-label="Chat"><IconChat /></Button>
          </>
        }
        title={`Diff · ${session?.title ?? id.slice(0, 8)}`}
        right={
          <>
            {totals ? <span className="oc-muted" style={{ fontSize: 12 }}>+{totals.add} −{totals.del}</span> : null}
            <Button onClick={() => setDiffs(null)} disabled={loading} aria-label="Refresh"><IconRefresh /></Button>
          </>
        }
      />
      <div className="oc-content">
        {error ? <div className="oc-banner error" style={{ margin: "var(--oc-space-4)" }}>{error}</div> : null}
        {loading ? (
          <Empty><StatusDot kind="busy" /> Computing diff…</Empty>
        ) : diffs && diffs.length === 0 ? (
          <Empty>No file changes in this session.</Empty>
        ) : diffs ? (
          <div style={{ padding: "var(--oc-space-4)" }}>
            {diffs.map((d) => (
              <div key={d.file} style={{ marginBottom: "var(--oc-space-2)" }}>
                <div className="oc-row clickable" style={{ padding: "var(--oc-space-2) var(--oc-space-3)", borderTop: "1px solid var(--oc-border)", background: "var(--oc-bg-element)" }} onClick={() => setOpen((prev) => { const n = new Set(prev); n.has(d.file) ? n.delete(d.file) : n.add(d.file); return n })}>
                  <span style={{ color: "var(--oc-secondary)" }}>{open.has(d.file) ? "−" : "+"}</span>
                  <strong style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{d.file}</strong>
                  <span className="oc-muted" style={{ fontSize: 11, marginLeft: "auto" }}>+{d.additions} −{d.deletions}</span>
                </div>
                {open.has(d.file) ? <DiffView d={d} /> : null}
              </div>
            ))}
          </div>
        ) : null}
      </div>
    </>
  )
}
