import "@xterm/xterm/css/xterm.css"
import { useEffect, useRef, useState } from "react"
import { useNavigate, useParams } from "react-router-dom"
import { Terminal } from "@xterm/xterm"
import { FitAddon } from "@xterm/addon-fit"
import { useConnectionStore, getApi, getWorkspace } from "@/store/connection"
import { useTabsStore } from "@/store/tabs"
import { PtyWsClient, type PtyWsState } from "@/lib/pty-ws"
import { Button, Empty, StatusDot, TopBar } from "@/components/tui"
import { IconPlus, IconRefresh, IconTrash } from "@/components/tui/icons"
import type { PtyDto } from "@/lib/types"

function PtyTerminal({ ptyId }: { ptyId: string }) {
  const navigate = useNavigate()
  const containerRef = useRef<HTMLDivElement>(null)
  const termRef = useRef<Terminal | null>(null)
  const wsRef = useRef<PtyWsClient | null>(null)
  const [state, setState] = useState<PtyWsState>("connecting")
  const config = useConnectionStore((s) => s.config)

  useEffect(() => {
    if (!containerRef.current || !config) return
    const container = containerRef.current
    const term = new Terminal({
      fontFamily: "var(--oc-mono), ui-monospace, monospace",
      fontSize: 13,
      cursorBlink: true,
      allowProposedApi: true,
      scrollback: 5000,
      theme: {
        background: "#11111b",
        foreground: "#cdd6f4",
        cursor: "#89b4fa",
        selectionBackground: "#45475a",
      },
    })
    const fit = new FitAddon()
    term.loadAddon(fit)
    term.open(container)
    termRef.current = term

    const ws = new PtyWsClient(config, {
      onState: (s) => {
        setState(s)
        if (s === "open") requestAnimationFrame(() => { try { fit.fit() } catch { /* ignore */ } })
      },
      onData: (d) => term.write(d),
    })
    wsRef.current = ws
    ws.connect(ptyId)

    const disposable = term.onData((data) => ws.send(data))

    const resizePty = (cols: number, rows: number) => {
      const api = getApi()
      void api?.updatePtySession(ptyId, { size: { cols, rows } }).catch(() => {})
    }
    const doFit = () => {
      try {
        fit.fit()
        const { cols, rows } = term
        resizePty(cols, rows)
      } catch { /* ignore */ }
    }
    const raf = requestAnimationFrame(doFit)
    const fontsReady = (document as Document & { fonts?: { ready: Promise<unknown> } }).fonts
    const fontsPromise = fontsReady?.ready.then(doFit)
    const lateTimer = window.setTimeout(doFit, 250)

    const ro = new ResizeObserver(doFit)
    ro.observe(container)
    term.focus()

    return () => {
      cancelAnimationFrame(raf)
      clearTimeout(lateTimer)
      void fontsPromise
      disposable.dispose()
      ro.disconnect()
      ws.disconnect()
      term.dispose()
      termRef.current = null
    }
  }, [ptyId, config])

  async function deletePty() {
    if (!confirm("Delete this terminal session?")) return
    const api = getApi()
    try {
      await api?.deletePtySession(ptyId)
    } catch { /* ignore */ }
    const store = useTabsStore.getState()
    const tab = store.tabs.find((t) => t.path === `/terminal/${ptyId}`)
    if (tab) {
      store.close(tab.id)
      const next = useTabsStore.getState().tabs.find((t) => t.id === useTabsStore.getState().activeId)
      if (next && next.path !== `/terminal/${ptyId}`) navigate(next.path)
    } else {
      navigate("/terminal")
    }
  }

  const dot: PtyWsState = state
  const dotKind = dot === "open" ? "idle" : dot === "connecting" ? "busy" : dot === "error" ? "error" : "disconnected"

  return (
    <>
      <TopBar
        title={`Term · ${ptyId.slice(0, 8)}`}
        right={
          <>
            <Button onClick={() => navigate("/terminal")}>List</Button>
            <Button variant="danger" onClick={() => void deletePty()} aria-label="Delete"><IconTrash /></Button>
          </>
        }
      />
      <div className="oc-content" style={{ padding: 0, overflow: "hidden" }}>
        <div style={{ display: "flex", flexDirection: "column", height: "100%", minHeight: 0, width: "100%" }}>
          <div className="oc-row" style={{ padding: "var(--oc-space-2) var(--oc-space-3)", gap: "var(--oc-space-3)", borderBottom: "1px solid var(--oc-border)", flex: "0 0 auto" }}>
            <StatusDot kind={dotKind} />
            <span className="oc-muted" style={{ fontSize: 11 }}>{ptyId.slice(0, 8)} · {state}</span>
          </div>
          <div ref={containerRef} style={{ flex: "1 1 auto", minHeight: 0, width: "100%", background: "#11111b", overflow: "hidden" }} />
        </div>
      </div>
    </>
  )
}

export function TerminalScreen() {
  const { ptyId } = useParams<{ ptyId: string }>()
  const navigate = useNavigate()
  const api = useConnectionStore((s) => s.api)
  const workspace = useConnectionStore((s) => s.workspace)
  const [ptys, setPtys] = useState<PtyDto[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [command, setCommand] = useState("/bin/bash")
  const [creating, setCreating] = useState(false)

  function refresh() {
    if (!api) return
    api.listPtySessions()
      .then((list) => setPtys(list ?? []))
      .catch((e) => setError(e instanceof Error ? e.message : String(e)))
  }

  useEffect(() => {
    refresh()
  }, [api, workspace])

  async function create() {
    if (!api) return
    setCreating(true)
    setError(null)
    try {
      const p = await api.createPtySession({ command: command.trim() || "/bin/bash", args: [], cwd: getWorkspace() || ".", title: `term ${new Date().toLocaleTimeString()}` })
      navigate(`/terminal/${p.id}`)
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setCreating(false)
    }
  }

  async function remove(id: string) {
    if (!api) return
    if (!confirm("Delete this terminal session?")) return
    try {
      await api.deletePtySession(id)
      const store = useTabsStore.getState()
      const tab = store.tabs.find((t) => t.path === `/terminal/${id}`)
      if (tab) store.close(tab.id)
      refresh()
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    }
  }

  if (ptyId) {
    return <PtyTerminal ptyId={ptyId} />
  }

  return (
    <>
      <TopBar
        title="Terminal"
        right={<Button onClick={() => refresh()} aria-label="Refresh"><IconRefresh /></Button>}
      />
      <div className="oc-content">
        <div style={{ padding: "var(--oc-space-4)" }}>
          <div className="oc-panel" style={{ padding: "var(--oc-space-3)", marginBottom: "var(--oc-space-4)" }}>
            <strong style={{ display: "block", marginBottom: "var(--oc-space-2)" }}>New terminal</strong>
            <div className="oc-row" style={{ gap: "var(--oc-space-2)" }}>
              <input value={command} onChange={(e) => setCommand(e.target.value)} placeholder="/bin/bash" style={{ flex: 1 }} />
              <Button variant="primary" onClick={() => create()} disabled={creating}><IconPlus /> New</Button>
            </div>
            <p className="oc-muted" style={{ fontSize: 11, marginTop: "var(--oc-space-2)" }}>
              Runs on the server at workspace <code>{getWorkspace() || "(server root)"}</code>. Each terminal opens in its own tab. Cross-origin terminals are routed through the dev/preview WS proxy with auth injected; production needs a WS-capable reverse proxy.
            </p>
          </div>

          {error ? <div className="oc-banner error" style={{ marginBottom: "var(--oc-space-4)" }}>{error}</div> : null}

          {ptys === null ? (
            <Empty><StatusDot kind="busy" /> Loading…</Empty>
          ) : ptys.length === 0 ? (
            <Empty>No terminal sessions. Create one above.</Empty>
          ) : (
            <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>
              {ptys.map((p) => (
                <li key={p.id} style={{ borderBottom: "1px solid var(--oc-border)" }}>
                  <div className="oc-row clickable" style={{ padding: "var(--oc-space-3) var(--oc-space-4)", gap: "var(--oc-space-3)" }} onClick={() => navigate(`/terminal/${p.id}`)}>
                    <StatusDot kind={p.status === "connected" ? "idle" : "muted"} />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div>{p.title}</div>
                      <div className="oc-muted" style={{ fontSize: 11 }}>{p.command} {(p.args ?? []).join(" ")} · {p.cwd} · {p.status}</div>
                    </div>
                    <button className="oc-btn danger" style={{ height: 28, padding: "0 8px" }} onClick={(e) => { e.stopPropagation(); void remove(p.id) }} aria-label="Delete"><IconTrash /></button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </>
  )
}
