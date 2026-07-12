import type { ReactNode } from "react"
import { NavLink, useLocation } from "react-router-dom"
import { useConnectionStore } from "@/store/connection"
import { StatusDot, type DotKind } from "@/components/tui"
import { IconFiles, IconSessions, IconSettings, IconTerminal, IconDiff } from "@/components/tui/icons"

interface NavItem {
  to: string
  label: string
  icon: (p: { width?: number; height?: number }) => ReactNode
}

const NAV: NavItem[] = [
  { to: "/sessions", label: "Sessions", icon: IconSessions },
  { to: "/providers", label: "Providers", icon: IconDiff },
  { to: "/files", label: "Files", icon: IconFiles },
  { to: "/terminal", label: "Terminal", icon: IconTerminal },
  { to: "/settings", label: "Settings", icon: IconSettings },
]

function sseDotKind(state: string): DotKind {
  if (state === "connected") return "idle"
  if (state === "connecting") return "busy"
  if (state === "error") return "error"
  return "disconnected"
}

function renderIcon(Icon: NavItem["icon"]) {
  return <Icon width={16} height={16} />
}

export function AppShell({ children }: { children: ReactNode }) {
  const location = useLocation()
  const status = useConnectionStore((s) => s.status)
  const sseState = useConnectionStore((s) => s.sseState)
  const workspace = useConnectionStore((s) => s.workspace)
  const inChat = location.pathname.startsWith("/chat/")
  const inDiff = location.pathname.startsWith("/diff/")

  const desktopNav = (
    <nav className="oc-side-nav">
      <NavLink to="/sessions">Sessions</NavLink>
      <NavLink to="/providers">Providers</NavLink>
      <NavLink to="/files">Files</NavLink>
      <NavLink to="/terminal">Terminal</NavLink>
      <NavLink to="/settings">Settings</NavLink>
    </nav>
  )

  return (
    <div className={`oc-app ${inChat ? "" : "has-bottom-nav"}`}>
      <aside className="oc-side">
        <div className="oc-side-brand">
          <span style={{ color: "var(--oc-primary)" }}>&gt;_</span> P4OC
        </div>
        {desktopNav}
        <div style={{ padding: "var(--oc-space-3) var(--oc-space-4)", borderTop: "1px solid var(--oc-border)" }}>
          <div className="oc-row" style={{ gap: "var(--oc-space-2)" }}>
            <StatusDot kind={sseDotKind(sseState)} title={`SSE: ${sseState}`} />
            <span className="oc-muted" style={{ fontSize: 11 }}>{status.state}</span>
          </div>
          <div className="oc-muted" style={{ fontSize: 11, marginTop: 6, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={workspace ?? "(global)"}>
            {workspace ?? "(global)"}
          </div>
        </div>
      </aside>

      <main className="oc-main">
        {children}
      </main>

      <nav className="oc-bottom-nav" aria-label="Primary">
        {NAV.map((item) => (
          <NavLink key={item.to} to={item.to} className={({ isActive }) => (isActive || (item.to === "/sessions" && (inChat || inDiff)) ? "active" : "")}>
            {renderIcon(item.icon)}
            <span>{item.label}</span>
          </NavLink>
        ))}
      </nav>
    </div>
  )
}
