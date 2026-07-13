import { useEffect, useState } from "react"
import { useNavigate } from "react-router-dom"
import { useConnectionStore } from "@/store/connection"
import { useTabsStore } from "@/store/tabs"
import { Banner, Button, Field, StatusDot } from "@/components/tui"

export function SetupScreen() {
  const navigate = useNavigate()
  const connect = useConnectionStore((s) => s.connect)
  const status = useConnectionStore((s) => s.status)
  const storedConfig = useConnectionStore((s) => s.config)
  const workspace = useConnectionStore((s) => s.workspace)

  const [url, setUrl] = useState(storedConfig?.url ?? "")
  const [password, setPassword] = useState(storedConfig?.password ?? "")
  const [workspaceDir, setWorkspaceDir] = useState(workspace ?? "")
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [autoTried, setAutoTried] = useState(false)

  useEffect(() => {
    if (status.state === "connected") {
      const state = useTabsStore.getState()
      const activeTab = state.tabs.find((t) => t.id === state.activeId)
      if (activeTab && activeTab.path !== "/sessions" && activeTab.path !== "/" && activeTab.path !== "/setup") {
        navigate(activeTab.path, { replace: true })
      } else {
        navigate("/sessions", { replace: true })
      }
    }
  }, [status.state, navigate])

  useEffect(() => {
    if (autoTried) return
    setAutoTried(true)
    if (storedConfig && status.state === "disconnected") {
      void doConnect(storedConfig.url, storedConfig.password, workspace ?? "")
    }
  }, [])

  async function doConnect(u: string, pw: string, dir: string) {
    setError(null)
    setSubmitting(true)
    try {
      await connect({ url: u, password: pw }, dir.trim() || null)
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setSubmitting(false)
    }
  }

  const busy = submitting || status.state === "connecting"

  return (
    <div style={{ height: "100%", display: "flex", alignItems: "center", justifyContent: "center", padding: "var(--oc-space-4)" }}>
      <div className="oc-panel" style={{ width: "100%", maxWidth: 460, padding: "var(--oc-space-5)" }}>
        <div style={{ display: "flex", alignItems: "center", gap: "var(--oc-space-2)", marginBottom: "var(--oc-space-4)" }}>
          <span style={{ color: "var(--oc-primary)", fontWeight: 700 }}>&gt;_</span>
          <strong style={{ letterSpacing: "0.04em" }}>P4OC — Pocket for OpenCode</strong>
        </div>
        <p className="oc-muted" style={{ marginTop: 0, fontSize: 13 }}>
          Connect to an OpenCode server. Start one with{" "}
          <code style={{ color: "var(--oc-info)" }}>opencode serve --hostname 0.0.0.0 --port 4096</code>
        </p>

        <form
          style={{ display: "flex", flexDirection: "column", gap: "var(--oc-space-4)" }}
          onSubmit={(e) => {
            e.preventDefault()
            void doConnect(url.trim(), password, workspaceDir)
          }}
        >
          <Field label="Server URL">
            <input
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="http://192.168.1.100:4096"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              inputMode="url"
            />
          </Field>
          <Field label="Password (optional)">
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="OPENCODE_SERVER_PASSWORD"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
            />
          </Field>
          <Field label="Workspace directory (optional)">
            <input
              value={workspaceDir}
              onChange={(e) => setWorkspaceDir(e.target.value)}
              placeholder="e.g. /home/me/project (server root if empty)"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
            />
          </Field>

          {error ? <Banner kind="error">{error}</Banner> : null}

          <Button type="submit" variant="primary" disabled={busy || !url.trim()} style={{ height: 36 }}>
            {busy ? <><StatusDot kind="busy" /> Connecting…</> : "Connect"}
          </Button>
        </form>

        <p className="oc-muted" style={{ fontSize: 11, marginTop: "var(--oc-space-4)" }}>
          Credentials are stored locally in your browser and sent as HTTP Basic auth on every request. In <code>npm run dev</code>/<code>preview</code>, cross-origin requests are auto-proxied to avoid CORS; in production, serve the app and API from the same origin (or a reverse proxy).
        </p>
      </div>
    </div>
  )
}
