import { useEffect, useRef, useState, type ReactNode } from "react"
import { createPortal } from "react-dom"
import { useLocation, useNavigate } from "react-router-dom"
import { useConnectionStore } from "@/store/connection"
import { useTabsStore, type Tab, type TabType } from "@/store/tabs"
import { typeFromPath } from "@/store/tabs"
import { StatusDot, type DotKind } from "@/components/tui"
import { Menu, type MenuItem } from "@/components/tui/Menu"
import { IconClose, IconFiles, IconPin, IconPlus, IconSessions, IconSettings, IconTerminal } from "@/components/tui/icons"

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
  const closeOthers = useTabsStore((s) => s.closeOthers)
  const togglePin = useTabsStore((s) => s.togglePin)
  const status = useConnectionStore((s) => s.status)
  const sseState = useConnectionStore((s) => s.sseState)
  const workspace = useConnectionStore((s) => s.workspace)
  const api = useConnectionStore((s) => s.api)

  const pathname = location.pathname
  const [ctxMenu, setCtxMenu] = useState<{ x: number; y: number; tabId: string } | null>(null)
  const ctxMenuRef = useRef<HTMLDivElement>(null)
  const longPressTimer = useRef<number | null>(null)
  const longPressStart = useRef<{ x: number; y: number } | null>(null)

  useEffect(() => {
    if (pathname === "/") return
    const type = typeFromPath(pathname)
    open({ type, path: pathname, title: titleFor(type, pathname) })
  }, [pathname, open])

  useEffect(() => {
    if (!ctxMenu) return
    const onDoc = (e: MouseEvent) => {
      if (ctxMenuRef.current?.contains(e.target as Node)) return
      setCtxMenu(null)
    }
    const onScroll = () => setCtxMenu(null)
    document.addEventListener("mousedown", onDoc)
    window.addEventListener("scroll", onScroll, true)
    window.addEventListener("resize", onScroll)
    return () => {
      document.removeEventListener("mousedown", onDoc)
      window.removeEventListener("scroll", onScroll, true)
      window.removeEventListener("resize", onScroll)
    }
  }, [ctxMenu])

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

  function startLongPress(e: React.TouchEvent, tab: Tab) {
    const touch = e.touches[0]
    longPressStart.current = { x: touch.clientX, y: touch.clientY }
    longPressTimer.current = window.setTimeout(() => {
      if (longPressStart.current) {
        setCtxMenu({ x: longPressStart.current.x, y: longPressStart.current.y, tabId: tab.id })
        longPressStart.current = null
      }
    }, 500)
  }

  function moveLongPress(e: React.TouchEvent) {
    if (!longPressStart.current || !longPressTimer.current) return
    const touch = e.touches[0]
    const dx = touch.clientX - longPressStart.current.x
    const dy = touch.clientY - longPressStart.current.y
    if (Math.sqrt(dx * dx + dy * dy) > 10) {
      clearTimeout(longPressTimer.current)
      longPressTimer.current = null
      longPressStart.current = null
    }
  }

  function endLongPress() {
    if (longPressTimer.current) { clearTimeout(longPressTimer.current); longPressTimer.current = null }
    longPressStart.current = null
  }

  function onContextMenu(e: React.MouseEvent, tab: Tab) {
    e.preventDefault()
    e.stopPropagation()
    setCtxMenu({ x: e.clientX, y: e.clientY, tabId: tab.id })
  }

  const sortedTabs = [...tabs].sort((a, b) => {
    const rank = (t: Tab) => (t.type === "sessions" ? 0 : t.pinned ? 1 : 2)
    return rank(a) - rank(b)
  })

  const tabList = (orientation: "row" | "col") => (
    <>
      {sortedTabs.map((t) => {
        const active = t.id === activeId
        return (
          <div
            key={t.id}
            className={`oc-tab ${active ? "active" : ""} ${t.pinned ? "pinned" : ""}`}
            style={orientation === "col" ? undefined : { flex: "0 0 auto", maxWidth: 160 }}
            onClick={() => onActivate(t)}
            onTouchStart={(e) => startLongPress(e, t)}
            onTouchMove={moveLongPress}
            onTouchEnd={endLongPress}
            onContextMenu={(e) => onContextMenu(e, t)}
            role="button"
            tabIndex={0}
            title={t.title}
          >
            <span className="oc-tab-icon">{tabIcon(t.type)}</span>
            <span className="oc-tab-title">{t.title}</span>
            {t.pinned ? (
              <button
                className="oc-tab-pin"
                aria-label="Unpin"
                onClick={(e) => { e.stopPropagation(); togglePin(t.id) }}
              >
                <IconPin width={12} height={12} />
              </button>
            ) : (
              <button
                className="oc-tab-close"
                aria-label="Close tab"
                onClick={(e) => { e.stopPropagation(); onClose(t.id) }}
              >
                <IconClose width={12} height={12} />
              </button>
            )}
          </div>
        )
      })}
    </>
  )

  const ctxTab = ctxMenu ? tabs.find((t) => t.id === ctxMenu.tabId) : null
  const ctxItems: MenuItem[] = []
  if (ctxTab) {
    if (ctxTab.type !== "sessions") {
      ctxItems.push({ label: ctxTab.pinned ? "Unpin" : "Pin", onSelect: () => { togglePin(ctxTab.id); setCtxMenu(null) } })
    }
    ctxItems.push({ label: "Close others", onSelect: () => { closeOthers(ctxTab.id); setCtxMenu(null); const next = useTabsStore.getState().tabs.find((t) => t.id === useTabsStore.getState().activeId); if (next && next.path !== pathname) navigate(next.path) } })
  }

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

      {ctxMenu && ctxTab ? createPortal(
        <div
          ref={ctxMenuRef}
          style={{
            position: "fixed",
            top: Math.min(ctxMenu.y, window.innerHeight - 100),
            left: Math.min(ctxMenu.x, window.innerWidth - 200),
            minWidth: 180,
            background: "var(--oc-bg-element)",
            border: "1px solid var(--oc-border)",
            zIndex: 1000,
          }}
          onClick={(e) => e.stopPropagation()}
        >
          {ctxItems.map((it) => (
            <button
              key={it.label}
              onClick={() => { setCtxMenu(null); it.onSelect() }}
              style={{
                display: "block",
                width: "100%",
                textAlign: "left",
                padding: "var(--oc-space-2) var(--oc-space-3)",
                color: it.danger ? "var(--oc-error)" : "var(--oc-text)",
                borderBottom: "1px solid var(--oc-border)",
              }}
            >
              {it.label}
            </button>
          ))}
        </div>,
        document.body,
      ) : null}
    </div>
  )
}
