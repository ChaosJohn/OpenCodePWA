import { useEffect, type ReactNode } from "react"
import { useLocation, useNavigate } from "react-router-dom"
import { useConnectionStore } from "@/store/connection"
import { useTabsStore, type Tab, type TabType } from "@/store/tabs"
import { typeFromPath } from "@/store/tabs"
import { StatusDot, type DotKind } from "@/components/tui"
import { Menu } from "@/components/tui/Menu"
import { IconClose, IconFiles, IconPlus, IconSessions, IconSettings, IconTerminal } from "@/components/tui/icons"

function sseDotKind(state: string): DotKind {
  if (state === "connected") return "idle"
  if (state === "connecting") return "busy"
  if (state === "error") return "error"
  return "disconnected"
}

function titleFor(type: TabType, path: string): string {
  switch (type) {
    case "sessions": return "Sessions"
    case "files": return "Files"
    case "terminal": {
      if (path === "/terminal") return "Terminal"
      const id = path.split("/").pop() ?? ""
      return `Term · ${id.slice(0, 8)}`
    }
    case "settings": return "Settings"
    case "providers": return "Providers"
    case "chat": return `Chat · ${path.split("/").pop()?.slice(0, 8) ?? "?"}`
    case "diff": return `Diff · ${path.split("/").pop()?.slice(0, 8) ?? "?"}`
    case "children": return `Children · ${path.split("/").pop()?.slice(0, 8) ?? "?"}`
    default: return "Tab"
  }
}

function tabIcon(type: TabType) {
  switch (type) {
    case "sessions": return <IconSessions width={14} height={14} />
    case "files": return <IconFiles width={14} height={14} />
    case "terminal": return <IconTerminal width={14} height={14} />
    case "settings": return <IconSettings width={14} height={14} />
    default: return null
  }
}

export function AppShell({ children }: { children: ReactNode }) {
  const location = useLocation()
  const navigate = useNavigate()
  const tabs = useTabsStore((s) => s.tabs)
  const activeId = useTabsStore((s) => s.activeId)
  const open = useTabsStore((s) => s.open)
  const close = useTabsStore((s) => s.close)
  const status = useConnectionStore((s) => s.status)
  const sseState = useConnectionStore((s) => s.sseState)
  const workspace = useConnectionStore((s) => s.workspace)
  const api = useConnectionStore((s) => s.api)

  const pathname = location.pathname

  useEffect(() => {
    const type = typeFromPath(pathname)
    open({ type, path: pathname, title: titleFor(type, pathname) })
  }, [pathname, open])

  async function newTerminalTab() {
    if (!api) { navigate("/terminal"); return }
    try {
      const p = await api.createPtySession({ command: "/bin/bash", args: [], cwd: workspace ?? ".", title: `term ${new Date().toLocaleTimeString()}` })
      navigate(`/terminal/${p.id}`)
    } catch {
      navigate("/terminal")
    }
  }

  const plusItems = [
    { label: "New Files tab", onSelect: () => navigate("/files") },
    { label: "New Terminal tab", onSelect: () => void newTerminalTab() },
    { label: "Settings", onSelect: () => navigate("/settings") },
  ]

  function onActivate(t: Tab) {
    if (t.path !== pathname) navigate(t.path)
  }

  function onClose(id: string) {
    const wasActive = id === activeId
    close(id)
    if (wasActive) {
      const next = useTabsStore.getState().tabs.find((t) => t.id === useTabsStore.getState().activeId)
      if (next && next.path !== pathname) navigate(next.path)
    }
  }

  const tabList = (orientation: "row" | "col") => (
    <>
      {tabs.map((t) => {
        const active = t.id === activeId
        return (
          <div
            key={t.id}
            className={`oc-tab ${active ? "active" : ""}`}
            style={orientation === "col" ? undefined : { flex: "0 0 auto", maxWidth: 160 }}
            onClick={() => onActivate(t)}
            role="button"
            tabIndex={0}
            title={t.title}
          >
            <span className="oc-tab-icon">{tabIcon(t.type)}</span>
            <span className="oc-tab-title">{t.title}</span>
            <button
              className="oc-tab-close"
              aria-label="Close tab"
              onClick={(e) => { e.stopPropagation(); onClose(t.id) }}
            >
              <IconClose width={12} height={12} />
            </button>
          </div>
        )
      })}
    </>
  )

  return (
    <div className="oc-app">
      <aside className="oc-side">
        <div className="oc-side-brand">
          <span style={{ color: "var(--oc-primary)" }}>&gt;_</span> P4OC
        </div>
        <div className="oc-side-tabs">{tabList("col")}</div>
        <div className="oc-side-foot">
          <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <StatusDot kind={sseDotKind(sseState)} title={`SSE: ${sseState}`} />
            <span className="oc-muted" style={{ fontSize: 11 }}>{status.state}</span>
          </div>
          <div className="oc-muted" style={{ fontSize: 11, marginTop: 6, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={workspace ?? "(global)"}>
            {workspace ?? "(global)"}
          </div>
          <div style={{ marginTop: 4 }}>
            <Menu trigger={<><IconPlus width={14} height={14} /> New</>} items={plusItems} placement="top" />
          </div>
        </div>
      </aside>

      <div className="oc-tabbar">
        <div className="oc-tabbar-scroll">{tabList("row")}</div>
        <Menu trigger={<><IconPlus width={14} height={14} /></>} items={plusItems} />
      </div>

      <main className="oc-main">
        {children}
      </main>
    </div>
  )
}
