import { useEffect, useState } from "react"
import { useNavigate } from "react-router-dom"
import { useConnectionStore } from "@/store/connection"
import { useSettingsStore, type ToolWidgetState } from "@/store/settings"
import { useChatInputStore } from "@/store/chatInput"
import { useTheme } from "@/theme/ThemeContext"
import { Banner, Button, Field, Segmented, Section, StatusDot, Stepper, Toggle, TopBar, type DotKind } from "@/components/tui"
import { ProvidersPanel } from "@/screens/Providers"

const STATUS_LEGEND: { kind: DotKind; label: string; desc: string }[] = [
  { kind: "idle", label: "Connected / idle", desc: "Server reachable; session not running." },
  { kind: "busy", label: "Running / busy", desc: "Agent is working — streaming via SSE." },
  { kind: "input", label: "Awaiting input", desc: "Permission or question pending your reply." },
  { kind: "error", label: "Error", desc: "Request failed or stream errored." },
  { kind: "muted", label: "Background / unknown", desc: "No live status." },
  { kind: "disconnected", label: "Disconnected", desc: "Not connected to SSE stream." },
]

export function SettingsScreen() {
  const navigate = useNavigate()
  const { themes, themeId, mode, oledBlack, setThemeId, setMode, setOledBlack } = useTheme()
  const config = useConnectionStore((s) => s.config)
  const workspace = useConnectionStore((s) => s.workspace)
  const health = useConnectionStore((s) => s.health)
  const status = useConnectionStore((s) => s.status)
  const forget = useConnectionStore((s) => s.forget)
  const reconnect = useConnectionStore((s) => s.reconnect)

  const s = useSettingsStore()
  const [editing, setEditing] = useState(false)

  const models = useChatInputStore((st) => st.models)
  const loaded = useChatInputStore((st) => st.loaded)
  const loadModels = useChatInputStore((st) => st.load)
  useEffect(() => {
    if (!loaded) void loadModels()
  }, [loaded, loadModels])

  const defaultModelKey = s.defaultModel ? `${s.defaultModel.providerID}/${s.defaultModel.modelID}` : ""

  const notifSupported = typeof Notification !== "undefined"
  const notifPerm = notifSupported ? Notification.permission : "unsupported"

  return (
    <>
      <TopBar title="Settings" />
      <div className="oc-content">
        <div style={{ padding: "var(--oc-space-4)", display: "flex", flexDirection: "column", gap: "var(--oc-space-4)", maxWidth: 640 }}>
          <Section title="Connection" desc="OpenCode server connection and workspace.">
            <div className="oc-muted" style={{ fontSize: 12, display: "flex", flexDirection: "column", gap: 4 }}>
              <div>Server: <span style={{ color: "var(--oc-text)" }}>{config?.url ?? "—"}</span></div>
              <div>Workspace: <span style={{ color: "var(--oc-text)" }}>{workspace ?? "(server root)"}</span></div>
              <div>Server version: <span style={{ color: "var(--oc-text)" }}>{health?.version ?? "—"}</span></div>
              <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                Status: <StatusDot kind={status.state === "connected" ? "idle" : status.state === "connecting" ? "busy" : status.state === "error" ? "error" : "disconnected"} /> {status.state}
              </div>
            </div>
            <div className="oc-row" style={{ flexWrap: "wrap" }}>
              <Button onClick={() => reconnect()}>Reconnect</Button>
              <Button onClick={() => setEditing(true)}>Edit…</Button>
              <Button
                variant="danger"
                onClick={() => {
                  if (confirm("Forget this connection and return to setup?")) {
                    forget()
                    navigate("/setup", { replace: true })
                  }
                }}
              >
                Disconnect & forget
              </Button>
            </div>
          </Section>

          <Section title="Appearance" desc="Theme, color mode, and display options.">
            <Field label="Color theme">
              <select value={themeId} onChange={(e) => setThemeId(e.target.value)}>
                {themes.map((t) => (
                  <option key={t.id} value={t.id}>{t.name}</option>
                ))}
              </select>
            </Field>
            <Segmented
              label="Color mode"
              value={mode}
              options={[
                { value: "system", label: "System" },
                { value: "dark", label: "Dark" },
                { value: "light", label: "Light" },
              ]}
              onChange={(v) => setMode(v)}
            />
            <Toggle label="OLED black backgrounds" desc="Pure black background in dark mode (saves power on OLED screens)." checked={oledBlack} onChange={setOledBlack} />
            <Stepper label="Message font size" value={s.messageFontSize} min={10} max={24} unit="px" onChange={(v) => s.set("messageFontSize", v)} />
            <Stepper label="Code block font size" value={s.codeFontSize} min={8} max={20} unit="px" onChange={(v) => s.set("codeFontSize", v)} />
            <Toggle label="Show line numbers in code blocks" checked={s.showLineNumbers} onChange={(v) => s.set("showLineNumbers", v)} />
          </Section>

          <Section title="Chat" desc="Input and message rendering behavior.">
            <Field label="Default model">
              <select
                value={defaultModelKey}
                onChange={(e) => {
                  const v = e.target.value
                  if (!v) { s.set("defaultModel", null); return }
                  const sep = v.indexOf("/")
                  if (sep < 0) return
                  s.set("defaultModel", { providerID: v.slice(0, sep), modelID: v.slice(sep + 1) })
                }}
              >
                <option value="">Server default</option>
                {models.map((m) => (
                  <option key={`${m.providerID}/${m.modelID}`} value={`${m.providerID}/${m.modelID}`}>
                    {m.name} ({m.providerName})
                  </option>
                ))}
              </select>
            </Field>
            <Toggle
              label="Enter to send"
              desc="Send with Enter; Shift+Enter for newline. When off, use the send button or Ctrl/Cmd+Enter."
              checked={s.enterToSend}
              onChange={(v) => s.set("enterToSend", v)}
            />
            <Toggle
              label="Expand reasoning by default"
              desc="Show the assistant's reasoning blocks expanded instead of collapsed."
              checked={s.expandReasoning}
              onChange={(v) => s.set("expandReasoning", v)}
            />
            <Segmented
              label="Default tool call display"
              value={s.toolWidgetDefaultState}
              options={[
                { value: "oneline" as ToolWidgetState, label: "Oneline" },
                { value: "compact" as ToolWidgetState, label: "Compact" },
                { value: "expanded" as ToolWidgetState, label: "Expanded" },
              ]}
              onChange={(v) => s.set("toolWidgetDefaultState", v)}
            />
            <Toggle
              label="Load all messages"
              desc="Fetch the entire message history when entering a chat. Turn off for paginated loading on large conversations."
              checked={s.loadAllMessages}
              onChange={(v) => s.set("loadAllMessages", v)}
            />
            {!s.loadAllMessages ? (
              <>
                <Stepper label="Initial load count" value={s.initialMessageCount} min={1} max={100} unit="msgs" onChange={(v) => s.set("initialMessageCount", v)} />
                <Stepper label="Load more count" value={s.loadMoreCount} min={1} max={100} unit="msgs" onChange={(v) => s.set("loadMoreCount", v)} />
              </>
            ) : null}
          </Section>

          <Section title="Connection behavior" desc="SSE auto-reconnect and timeout.">
            <Toggle
              label="Auto-reconnect"
              desc="Automatically reconnect when the SSE stream drops."
              checked={s.autoReconnect}
              onChange={(v) => s.set("autoReconnect", v)}
            />
            {s.autoReconnect ? (
              <Stepper label="Reconnect timeout" value={s.reconnectTimeout} min={15} max={120} step={5} unit="s" onChange={(v) => s.set("reconnectTimeout", v)} />
            ) : null}
          </Section>

          <Section title="Providers & Agents" desc="Read-only view of configured providers, models, and agents. Editing lives in the OpenCode config on the server." collapsible defaultOpen={false}>
            <ProvidersPanel />
          </Section>

          <Section title="Notifications" desc="Browser notifications for background events. Requires notification permission.">
            <div className="oc-muted" style={{ fontSize: 12 }}>
              Permission: <span style={{ color: "var(--oc-text)" }}>{notifPerm}</span>
              {" "}· supported: <span style={{ color: "var(--oc-text)" }}>{notifSupported ? "yes" : "no"}</span>
            </div>
            {notifSupported && notifPerm !== "granted" ? (
              <Button onClick={() => { void Notification.requestPermission() }}>Request permission</Button>
            ) : null}
            <Toggle
              label="Enable notifications"
              desc="Show notifications when the app is in the background."
              checked={s.notificationsEnabled}
              onChange={(v) => s.set("notificationsEnabled", v)}
            />
            <Toggle label="Permission requests" desc="Notify when a tool needs approval." checked={s.notifyPermissions} onChange={(v) => s.set("notifyPermissions", v)} />
            <Toggle label="AI questions" desc="Notify when the AI asks a question." checked={s.notifyQuestions} onChange={(v) => s.set("notifyQuestions", v)} />
            <Toggle label="Response completion" desc="Notify when the assistant finishes in the background." checked={s.notifyOnCompletion} onChange={(v) => s.set("notifyOnCompletion", v)} />
          </Section>

          <Section title="Status dots">
            <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: "var(--oc-space-2)" }}>
              {STATUS_LEGEND.map((d) => (
                <li key={d.label} className="oc-row" style={{ gap: "var(--oc-space-3)" }}>
                  <StatusDot kind={d.kind} />
                  <div>
                    <div>{d.label}</div>
                    <div className="oc-muted" style={{ fontSize: 11 }}>{d.desc}</div>
                  </div>
                </li>
              ))}
            </ul>
          </Section>

          <Section title="About">
            <p className="oc-muted" style={{ fontSize: 12, margin: 0 }}>
              P4OC Web — a PWA port of the P4OC Android client for the OpenCode server. Community project, not affiliated with OpenCode.
            </p>
          </Section>
        </div>
      </div>

      {editing && config ? (
        <EditConnectionModal
          initial={{ url: config.url, password: config.password, workspace: workspace ?? "" }}
          onCancel={() => setEditing(false)}
          onSubmit={({ url, password, ws }) => {
            setEditing(false)
            void useConnectionStore.getState().connect({ url, password }, ws.trim() || null).then(() => navigate("/sessions")).catch(() => {})
          }}
        />
      ) : null}
    </>
  )
}

function EditConnectionModal({
  initial,
  onSubmit,
  onCancel,
}: {
  initial: { url: string; password: string; workspace: string }
  onSubmit: (v: { url: string; password: string; ws: string }) => void
  onCancel: () => void
}) {
  const [url, setUrl] = useState(initial.url)
  const [password, setPassword] = useState(initial.password)
  const [ws, setWs] = useState(initial.workspace)
  const [err, setErr] = useState<string | null>(null)
  return (
    <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.6)", display: "flex", alignItems: "center", justifyContent: "center", padding: "var(--oc-space-4)" }} onClick={onCancel}>
      <div className="oc-panel" style={{ width: "100%", maxWidth: 420, padding: "var(--oc-space-4)", display: "flex", flexDirection: "column", gap: "var(--oc-space-3)" }} onClick={(e) => e.stopPropagation()}>
        <strong>Edit connection</strong>
        {err ? <Banner kind="error">{err}</Banner> : null}
        <Field label="Server URL"><input value={url} onChange={(e) => setUrl(e.target.value)} /></Field>
        <Field label="Password"><input type="password" value={password} onChange={(e) => setPassword(e.target.value)} /></Field>
        <Field label="Workspace directory"><input value={ws} onChange={(e) => setWs(e.target.value)} /></Field>
        <div className="oc-row" style={{ justifyContent: "flex-end" }}>
          <Button onClick={onCancel}>Cancel</Button>
          <Button variant="primary" onClick={() => { if (!url.trim()) { setErr("URL is required"); return } onSubmit({ url: url.trim(), password, ws }) }}>Save & reconnect</Button>
        </div>
      </div>
    </div>
  )
}
