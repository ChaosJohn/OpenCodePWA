import { create } from "zustand"
import { readJSON, writeJSON } from "@/lib/storage"

export type TabType = "sessions" | "chat" | "files" | "terminal" | "diff" | "children" | "settings" | "providers"

export interface Tab {
  id: string
  type: TabType
  path: string
  title: string
  pinned?: boolean
}

interface TabsStore {
  tabs: Tab[]
  activeId: string | null
  open: (tab: { type: TabType; path: string; title: string; id?: string }) => string
  close: (id: string) => void
  closeOthers: (exceptId: string) => void
  togglePin: (id: string) => void
  setActive: (id: string) => void
  updateActive: (patch: Partial<Tab>) => void
  updateByPath: (path: string, patch: Partial<Tab>) => void
  reset: () => void
}

const LS = "p4oc.tabs"

function dedupeKey(t: { type: TabType; path: string }): string {
  if (t.type === "chat" || t.type === "diff" || t.type === "children" || t.type === "terminal") return `${t.type}:${t.path}`
  return t.type
}

export function typeFromPath(path: string): TabType {
  if (path === "/sessions") return "sessions"
  if (path.startsWith("/sessions/children/")) return "children"
  if (path.startsWith("/chat/")) return "chat"
  if (path.startsWith("/diff/")) return "diff"
  if (path.startsWith("/files")) return "files"
  if (path === "/terminal" || path.startsWith("/terminal/")) return "terminal"
  if (path === "/providers") return "providers"
  if (path === "/settings") return "settings"
  return "sessions"
}

let seq = 0
function genId(): string {
  seq += 1
  return `t${Date.now().toString(36)}${seq.toString(36)}`
}

const persisted = readJSON<{ tabs: Tab[]; activeId: string | null } | null>(LS, null)
const initialTabs: Tab[] = persisted?.tabs?.length ? persisted.tabs : [{ id: genId(), type: "sessions", path: "/sessions", title: "Sessions" }]
const initialActive = persisted?.activeId && initialTabs.some((t) => t.id === persisted.activeId)
  ? persisted.activeId
  : initialTabs[0]?.id ?? null

function persist(state: { tabs: Tab[]; activeId: string | null }): void {
  writeJSON(LS, state)
}

export const useTabsStore = create<TabsStore>((set, get) => ({
  tabs: initialTabs,
  activeId: initialActive,
  open: (tab) => {
    const key = dedupeKey(tab)
    const existing = get().tabs.find((t) => dedupeKey(t) === key)
    if (existing) {
      const patch: Partial<Tab> = {}
      if (tab.path !== existing.path) patch.path = tab.path
      if (tab.title && tab.title !== existing.title) patch.title = tab.title
      if (Object.keys(patch).length) {
        const tabs = get().tabs.map((t) => (t.id === existing.id ? { ...t, ...patch } : t))
        const state = { tabs, activeId: existing.id }
        set(state); persist(state)
      } else {
        const state = { activeId: existing.id }
        set(state); persist({ ...state, tabs: get().tabs })
      }
      return existing.id
    }
    const id = tab.id ?? genId()
    const newTab: Tab = { id, type: tab.type, path: tab.path, title: tab.title }
    const tabs = [...get().tabs, newTab]
    const state = { tabs, activeId: id }
    set(state); persist(state)
    return id
  },
  close: (id) => {
    const { tabs, activeId } = get()
    const idx = tabs.findIndex((t) => t.id === id)
    if (idx < 0) return
    const nextTabs = tabs.filter((t) => t.id !== id)
    let finalTabs = nextTabs
    let nextActive = activeId
    if (activeId === id) {
      const fallback = nextTabs[idx] ?? nextTabs[idx - 1] ?? nextTabs[0] ?? null
      if (fallback) {
        nextActive = fallback.id
      } else {
        const fb = { id: genId(), type: "sessions" as TabType, path: "/sessions", title: "Sessions" }
        finalTabs = [fb]
        nextActive = fb.id
      }
    }
    const state = { tabs: finalTabs, activeId: nextActive }
    set(state); persist(state)
  },
  closeOthers: (exceptId) => {
    const { tabs, activeId } = get()
    const keep = tabs.filter((t) => t.id === exceptId || t.pinned || t.type === "sessions")
    if (keep.length === tabs.length) return
    let nextActive = activeId
    if (!keep.some((t) => t.id === activeId)) nextActive = exceptId
    const state = { tabs: keep, activeId: nextActive }
    set(state); persist(state)
  },
  togglePin: (id) => {
    const tabs = get().tabs.map((t) => (t.id === id ? { ...t, pinned: !t.pinned } : t))
    const rank = (t: Tab) => (t.type === "sessions" ? 0 : t.pinned ? 1 : 2)
    const sorted = [...tabs].sort((a, b) => {
      const d = rank(a) - rank(b)
      if (d !== 0) return d
      return tabs.indexOf(a) - tabs.indexOf(b)
    })
    const state = { tabs: sorted }
    set(state); persist({ ...state, activeId: get().activeId })
  },
  setActive: (id) => {
    if (get().activeId === id) return
    const state = { activeId: id }
    set(state); persist({ ...state, tabs: get().tabs })
  },
  updateActive: (patch) => {
    const { tabs, activeId } = get()
    if (!activeId) return
    const tabs2 = tabs.map((t) => (t.id === activeId ? { ...t, ...patch } : t))
    const state = { tabs: tabs2 }
    set(state); persist({ ...state, activeId })
  },
  updateByPath: (path, patch) => {
    const tabs = get().tabs.map((t) => (t.path === path ? { ...t, ...patch } : t))
    const state = { tabs }
    set(state); persist({ ...state, activeId: get().activeId })
  },
  reset: () => {
    const fb = { id: genId(), type: "sessions" as TabType, path: "/sessions", title: "Sessions" }
    const state = { tabs: [fb], activeId: fb.id }
    set(state); persist(state)
  },
}))

export function getActiveTab(): Tab | null {
  const { tabs, activeId } = useTabsStore.getState()
  return tabs.find((t) => t.id === activeId) ?? null
}
