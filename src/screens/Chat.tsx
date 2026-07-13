import { useEffect, useRef, useState } from "react"
import { useNavigate, useParams } from "react-router-dom"
import type { MessageWrapperDto } from "@/lib/types"
import { useChatStore } from "@/store/chat"
import { useQuestionStore } from "@/store/questions"
import { getApi, getWorkspace, useConnectionStore } from "@/store/connection"
import { useSettingsStore } from "@/store/settings"
import { selectSessionStatus, useSessionStore } from "@/store/session"
import { useTabsStore } from "@/store/tabs"
import { Button, Empty, StatusDot, TopBar, type DotKind } from "@/components/tui"
import { IconAbort, IconBack, IconDiff, IconMore, IconSend, IconShare } from "@/components/tui/icons"
import { Menu } from "@/components/tui/Menu"
import { MessageView } from "@/components/chat/MessageView"
import { TodoPanel } from "@/components/chat/TodoPanel"
import { QuestionPanel } from "@/components/chat/QuestionPanel"
import { ModelAgentBar } from "@/components/chat/ModelAgentBar"
import { FilePickerDialog } from "@/components/chat/FilePicker"
import { useChatInputStore } from "@/store/chatInput"

const EMPTY_MESSAGES: MessageWrapperDto[] = []

function statusDot(state: { type: string } | null): DotKind {
  if (!state) return "muted"
  if (state.type === "busy") return "busy"
  if (state.type === "idle") return "idle"
  if (state.type === "retry") return "error"
  return "muted"
}

function lastAssistantMessageId(messages: MessageWrapperDto[]): string | null {
  for (let i = messages.length - 1; i >= 0; i--) {
    const m = messages[i]
    if (m.info.role !== "user" && m.info.id) return m.info.id
  }
  return null
}

export function ChatScreen() {
  const { id = "" } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const load = useChatStore((s) => s.load)
  const send = useChatStore((s) => s.send)
  const abort = useChatStore((s) => s.abort)
  const messages = useChatStore((s) => s.messages[id] ?? EMPTY_MESSAGES)
  const sending = useChatStore((s) => s.sending[id] ?? false)
  const error = useChatStore((s) => s.error[id] ?? null)
  const loading = useChatStore((s) => s.loading[id] ?? false)
  const loadedAll = useChatStore((s) => s.loadedAll[id] ?? false)
  const loadingOlder = useChatStore((s) => s.loadingOlder[id] ?? false)
  const loadOlder = useChatStore((s) => s.loadOlder)
  const statuses = useSessionStore((s) => s.statuses)
  const sessions = useSessionStore((s) => s.sessions)
  const refreshSessions = useSessionStore((s) => s.refresh)
  const api = useConnectionStore((s) => s.api)
  const enterToSend = useSettingsStore((s) => s.enterToSend)
  const selectedAgent = useChatInputStore((s) => s.selectedAgent)
  const selectedModel = useChatInputStore((s) => s.selectedModel)
  const attachedFiles = useChatInputStore((s) => s.attachedFiles)
  const clearFiles = useChatInputStore((s) => s.clearFiles)
  const loadInput = useChatInputStore((s) => s.load)
  const chatTab = useTabsStore((s) => s.tabs.find((t) => t.type === "chat" && t.path === `/chat/${id}`))
  const updateByPath = useTabsStore((s) => s.updateByPath)

  const [input, setInput] = useState("")
  const [toast, setToast] = useState<string | null>(null)
  const [showFilePicker, setShowFilePicker] = useState(false)
  const scrollerRef = useRef<HTMLDivElement>(null)
  const bottomRef = useRef<HTMLDivElement>(null)
  const prevScrollHeightRef = useRef(0)
  const session = sessions.find((s) => s.id === id)
  const status = selectSessionStatus(id, statuses)
  const busy = sending || status?.type === "busy"
  const lastId = messages[messages.length - 1]?.info.id
  const lastIdRef = useRef<string | undefined>(undefined)

  useEffect(() => {
    lastIdRef.current = undefined
    if (id) {
      void load(id)
      void useQuestionStore.getState().load(id)
      void loadInput()
    }
  }, [id, load, loadInput])

  useEffect(() => {
    if (!session?.title || !chatTab) return
    const newTitle = session.title.length > 32 ? session.title.slice(0, 30) + "…" : session.title
    if (chatTab.title !== newTitle) updateByPath(`/chat/${id}`, { title: newTitle })
  }, [session?.title, chatTab, updateByPath, id])

  useEffect(() => {
    if (lastIdRef.current !== lastId) {
      lastIdRef.current = lastId
      if (lastId) bottomRef.current?.scrollIntoView({ block: "end" })
    }
  }, [lastId])

  useEffect(() => {
    const el = scrollerRef.current
    if (!el || prevScrollHeightRef.current === 0) return
    const diff = el.scrollHeight - prevScrollHeightRef.current
    if (diff > 0) el.scrollTop = diff
    prevScrollHeightRef.current = 0
  }, [messages.length])

  useEffect(() => {
    const scroller = scrollerRef.current
    if (!scroller) return
    const onScroll = () => {
      const el = scrollerRef.current
      if (!el) return
      if (el.scrollTop <= 0 && !loadingOlder && !loadedAll && messages.length > 0) {
        prevScrollHeightRef.current = el.scrollHeight
        void loadOlder(id)
      }
    }
    scroller.addEventListener("scroll", onScroll, { passive: true })
    return () => scroller.removeEventListener("scroll", onScroll)
  }, [loadingOlder, loadedAll, messages.length, loadOlder, id])

  function flash(msg: string) {
    setToast(msg)
    setTimeout(() => setToast(null), 2500)
  }

  async function onSend() {
    const text = input.trim()
    if (!text || !api || busy) return
    setInput("")
    const files = [...attachedFiles]
    clearFiles()
    await send(id, text, {
      agent: selectedAgent ?? undefined,
      providerID: selectedModel?.providerID,
      modelID: selectedModel?.modelID,
      files: files.map((f) => ({ name: f.name, url: `file://${f.absolute}` })),
    })
    void refreshSessions()
  }

  async function onAbort() {
    await abort(id)
    void refreshSessions()
  }

  async function fork() {
    const a = getApi()
    if (!a) return
    try {
      const s = await a.forkSession(id, { messageID: lastAssistantMessageId(messages) }, getWorkspace())
      await refreshSessions()
      navigate(`/chat/${s.id}`)
      flash(`Forked to ${s.id.slice(0, 8)}`)
    } catch (e) { flash(e instanceof Error ? e.message : String(e)) }
  }

  async function share() {
    const a = getApi()
    if (!a) return
    try {
      const s = await a.shareSession(id, getWorkspace())
      const url = s.share?.url
      if (url) {
        await navigator.clipboard.writeText(url).catch(() => {})
        flash(`Share link copied: ${url}`)
      } else {
        flash("Session shared (no URL returned).")
      }
      await refreshSessions()
    } catch (e) { flash(e instanceof Error ? e.message : String(e)) }
  }

  async function unshare() {
    const a = getApi()
    if (!a) return
    try {
      await a.unshareSession(id, getWorkspace())
      await refreshSessions()
      flash("Unshared.")
    } catch (e) { flash(e instanceof Error ? e.message : String(e)) }
  }

  async function summarize() {
    const a = getApi()
    if (!a) return
    try {
      await a.summarizeSession(id, getWorkspace())
      flash("Summarize requested — summary will arrive via SSE.")
    } catch (e) { flash(e instanceof Error ? e.message : String(e)) }
  }

  async function revert() {
    const a = getApi()
    if (!a) return
    const messageID = lastAssistantMessageId(messages)
    if (!messageID) { flash("No assistant message to revert to."); return }
    if (!confirm("Revert to the latest assistant message? This undoes subsequent changes.")) return
    try {
      await a.revertSession(id, { messageID }, getWorkspace())
      await refreshSessions()
      void load(id)
      flash("Reverted.")
    } catch (e) { flash(e instanceof Error ? e.message : String(e)) }
  }

  async function unrevert() {
    const a = getApi()
    if (!a) return
    try {
      await a.unrevertSession(id, getWorkspace())
      await refreshSessions()
      void load(id)
      flash("Unreverted.")
    } catch (e) { flash(e instanceof Error ? e.message : String(e)) }
  }

  async function viewChildren() {
    navigate(`/sessions/children/${id}`)
  }

  const actions = [
    { label: "Fork from here", onSelect: fork, hint: "New session from latest reply" },
    { label: "Summarize", onSelect: summarize },
    { label: session?.share ? "Unshare" : "Share (copy link)", onSelect: session?.share ? unshare : share },
    { label: "Revert to latest", onSelect: revert, danger: true },
    { label: "Unrevert", onSelect: unrevert },
    { label: "Sub-sessions", onSelect: viewChildren, hint: "Child sessions (sub-agents)" },
  ]

  return (
    <>
      <TopBar
        left={<Button onClick={() => navigate("/sessions")} aria-label="Back"><IconBack /></Button>}
        title={session?.title || id.slice(0, 8)}
        right={
          <>
            <StatusDot kind={statusDot(status)} title={status?.type ?? "unknown"} />
            <Button onClick={() => navigate(`/diff/${id}`)} aria-label="Diff"><IconDiff /></Button>
            {session?.share ? <IconShare aria-label="Shared" /> : null}
            <Menu trigger={<><IconMore /></>} items={actions} />
          </>
        }
      />
      <TodoPanel sessionId={id} />
      <div className="oc-content" ref={scrollerRef}>
        {error ? <div className="oc-banner error" style={{ margin: "var(--oc-space-4)" }}>{error}</div> : null}
        {toast ? <div className="oc-banner info" style={{ margin: "var(--oc-space-4)" }}>{toast}</div> : null}
        {loading && messages.length === 0 ? (
          <Empty><StatusDot kind="busy" /> Loading conversation…</Empty>
        ) : messages.length === 0 ? (
          <Empty>Start the conversation below.</Empty>
        ) : (
          <div className="oc-chat-list">
            {loadingOlder ? (
              <div style={{ display: "flex", justifyContent: "center", padding: "var(--oc-space-3)" }}>
                <StatusDot kind="busy" /> <span className="oc-muted">Loading older messages…</span>
              </div>
            ) : null}
            {messages.map((m) => (
              <MessageView key={m.info.id} wrapper={m} />
            ))}
            <div ref={bottomRef} />
          </div>
        )}
      </div>
      <QuestionPanel sessionId={id} />
      <ModelAgentBar />
      {attachedFiles.length > 0 ? (
        <div className="oc-row" style={{ gap: "var(--oc-space-1)", padding: "0 var(--oc-space-4)", flexWrap: "wrap", flexShrink: 0 }}>
          {attachedFiles.map((f) => (
            <span key={f.path} className="oc-row" style={{ gap: 4, padding: "2px 6px", border: "1px solid var(--oc-border)", background: "var(--oc-bg-panel)", fontSize: 11 }}>
              {f.name}
              <button onClick={() => useChatInputStore.getState().detachFile(f.path)} style={{ border: "none", background: "none", color: "var(--oc-text-muted)", cursor: "pointer", padding: 0, fontSize: 11, lineHeight: 1 }}>×</button>
            </span>
          ))}
        </div>
      ) : null}
      <div className="oc-chat-input">
        <button
          onClick={() => setShowFilePicker(true)}
          className="oc-chat-plus"
          aria-label="Attach file"
        >+</button>
        <textarea
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== "Enter") return
            const mod = e.metaKey || e.ctrlKey
            if (enterToSend ? !e.shiftKey : mod) {
              e.preventDefault()
              void onSend()
            }
          }}
          placeholder={enterToSend ? "Message… (Enter to send)" : "Message… (Ctrl/⌘+Enter to send)"}
          disabled={!api}
          rows={1}
        />
        {busy ? (
          <Button variant="danger" onClick={() => void onAbort()} aria-label="Abort"><IconAbort /> Abort</Button>
        ) : (
          <Button variant="primary" onClick={() => void onSend()} disabled={!input.trim()} aria-label="Send"><IconSend /></Button>
        )}
      </div>
      {showFilePicker ? <FilePickerDialog onClose={() => setShowFilePicker(false)} /> : null}
    </>
  )
}
