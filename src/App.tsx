import { useEffect, type ReactNode } from "react"
import { Navigate, Route, Routes, useLocation, useNavigate } from "react-router-dom"
import { useConnectionStore } from "@/store/connection"
import { subscribeChatStore, subscribeSessionStore, subscribeTodoStore } from "@/store"
import { subscribeQuestionStore } from "@/store/questions"
import { useSettingsStore } from "@/store/settings"
import { useChatInputStore } from "@/store/chatInput"
import { useTabsStore } from "@/store/tabs"
import { subscribeNotificationSink } from "@/store/notifications"
import { AppShell } from "@/components/AppShell"
import { SetupScreen } from "@/screens/Setup"
import { SessionsScreen } from "@/screens/Sessions"
import { ChatScreen } from "@/screens/Chat"
import { SessionChildrenScreen } from "@/screens/SessionChildren"
import { FilesScreen } from "@/screens/Files"
import { DiffScreen } from "@/screens/Diff"
import { SettingsScreen } from "@/screens/Settings"
import { TerminalScreen } from "@/screens/Terminal"
import { ProvidersScreen } from "@/screens/Providers"
import { OAuthCallbackScreen } from "@/screens/OAuthCallback"

function SettingsVars() {
  const messageFontSize = useSettingsStore((s) => s.messageFontSize)
  const codeFontSize = useSettingsStore((s) => s.codeFontSize)
  useEffect(() => {
    const root = document.documentElement
    root.style.setProperty("--oc-md-font-size", `${messageFontSize}px`)
    root.style.setProperty("--oc-code-font-size", `${codeFontSize}px`)
  }, [messageFontSize, codeFontSize])
  return null
}

function TabRestore() {
  const navigate = useNavigate()
  useEffect(() => {
    const state = useTabsStore.getState()
    const activeTab = state.tabs.find((t) => t.id === state.activeId)
    if (activeTab && activeTab.path !== "/sessions" && activeTab.path !== "/" && activeTab.path !== "/setup") {
      navigate(activeTab.path, { replace: true })
    } else {
      navigate("/sessions", { replace: true })
    }
  }, [navigate])
  return null
}

function ConnectionGate({ children }: { children: ReactNode }) {
  const connected = useConnectionStore((s) => s.status.state === "connected" || s.status.state === "connecting")
  const location = useLocation()
  const navigate = useNavigate()
  useEffect(() => {
    if (!connected && location.pathname !== "/setup") navigate("/setup", { replace: true })
  }, [connected, location.pathname, navigate])
  if (!connected) return <SetupScreen />
  return <>{children}</>
}

function ViewportHeight() {
  useEffect(() => {
    const vv = window.visualViewport
    if (!vv) return
    function apply() {
      const kb = Math.max(0, window.innerHeight - vv!.height)
      const adjusted = window.innerHeight - (kb * 1 / 8)
      document.documentElement.style.height = `${adjusted}px`
    }
    function applyRetry() {
      apply()
      let last = vv!.height
      let n = 0
      const tick = () => {
        const h = vv!.height
        if (h !== last) { last = h; apply() }
        if (n++ < 30) requestAnimationFrame(tick)
      }
      tick()
    }
    vv.addEventListener("resize", apply)
    vv.addEventListener("scroll", apply)
    document.addEventListener("focusin", applyRetry)
    document.addEventListener("focusout", applyRetry)
    apply()
    return () => {
      vv.removeEventListener("resize", apply)
      vv.removeEventListener("scroll", apply)
      document.removeEventListener("focusin", applyRetry)
      document.removeEventListener("focusout", applyRetry)
      document.documentElement.style.height = ""
    }
  }, [])
  return null
}

export function App() {
  useEffect(() => {
    subscribeSessionStore()
    subscribeChatStore()
    subscribeTodoStore()
    subscribeQuestionStore()
    subscribeNotificationSink()
    void useChatInputStore.getState().load()
  }, [])
  return (
    <>
      <ViewportHeight />
      <SettingsVars />
      <Routes>
        <Route path="/setup" element={<SetupScreen />} />
        <Route
          path="/*"
          element={
            <ConnectionGate>
              <AppShell>
                <Routes>
                  <Route path="/" element={<TabRestore />} />
                  <Route path="/sessions" element={<SessionsScreen />} />
                  <Route path="/sessions/children/:id" element={<SessionChildrenScreen />} />
                  <Route path="/chat/:id" element={<ChatScreen />} />
                  <Route path="/files/*" element={<FilesScreen />} />
                  <Route path="/diff/:id" element={<DiffScreen />} />
                  <Route path="/providers" element={<ProvidersScreen />} />
                  <Route path="/oauth/callback" element={<OAuthCallbackScreen />} />
                  <Route path="/settings" element={<SettingsScreen />} />
                  <Route path="/terminal" element={<TerminalScreen />} />
                  <Route path="/terminal/:ptyId" element={<TerminalScreen />} />
                  <Route path="*" element={<Navigate to="/sessions" replace />} />
                </Routes>
              </AppShell>
            </ConnectionGate>
          }
        />
      </Routes>
    </>
  )
}
