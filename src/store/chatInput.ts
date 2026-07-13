import { create } from "zustand"
import type { AgentDto, ProviderDto } from "@/lib/types"
import { readJSON, writeJSON } from "@/lib/storage"
import { useConnectionStore } from "./connection"
import { useSettingsStore } from "./settings"

export interface ModelOption {
  providerID: string
  modelID: string
  name: string
  providerName: string
  contextLength?: number | null
}

export interface ModelRef {
  providerID: string
  modelID: string
}

export interface AttachedFile {
  path: string
  name: string
  absolute: string
}

interface ChatInputStore {
  agents: AgentDto[]
  models: ModelOption[]
  selectedAgent: string | null
  selectedModel: ModelRef | null
  recentModels: ModelRef[]
  attachedFiles: AttachedFile[]
  loaded: boolean
  load: () => Promise<void>
  cycleAgent: () => void
  selectModel: (m: ModelRef) => void
  attachFile: (f: AttachedFile) => void
  detachFile: (path: string) => void
  clearFiles: () => void
}

function flattenModels(providers: ProviderDto[], connected: string[]): ModelOption[] {
  const out: ModelOption[] = []
  for (const p of providers) {
    if (!connected.includes(p.id)) continue
    const models = p.models ?? {}
    for (const [id, m] of Object.entries(models)) {
      out.push({
        providerID: p.id,
        modelID: id,
        name: m.name || id,
        providerName: p.name,
        contextLength: m.contextLength,
      })
    }
  }
  return out
}

const RECENT_LS = "p4oc.recentModels"
const MAX_RECENT = 10

function loadRecent(): ModelRef[] {
  return readJSON<ModelRef[]>(RECENT_LS, [])
}

function saveRecent(list: ModelRef[]): void {
  writeJSON(RECENT_LS, list.slice(0, MAX_RECENT))
}

function modelInList(m: ModelRef, list: ModelOption[]): boolean {
  return list.some((x) => x.providerID === m.providerID && x.modelID === m.modelID)
}

export const useChatInputStore = create<ChatInputStore>((set, get) => ({
  agents: [],
  models: [],
  selectedAgent: null,
  selectedModel: null,
  recentModels: loadRecent(),
  attachedFiles: [],
  loaded: false,
  load: async () => {
    if (get().loaded) return
    const api = useConnectionStore.getState().api
    if (!api) return
    try {
      const [agents, providersResp] = await Promise.all([api.getAgents(), api.getProviders()])
      const primaryAgents = (agents as AgentDto[]).filter((a) => a.mode === "primary" && !a.hidden)
      const defaultAgent = primaryAgents.find((a) => a.name === "build") ?? primaryAgents[0]
      const models = flattenModels(
        providersResp.all ?? [],
        providersResp.connected ?? [],
      )
      const recent = loadRecent()
      const lastUsed = recent[0]
      const settingsDefault = useSettingsStore.getState().defaultModel
      const serverDefault = providersResp.default
        ? Object.entries(providersResp.default)[0]
        : null
      const selectedModel: ModelRef | null =
        lastUsed && modelInList(lastUsed, models) ? lastUsed
        : settingsDefault && modelInList(settingsDefault, models) ? settingsDefault
        : serverDefault ? { providerID: serverDefault[0], modelID: serverDefault[1] }
        : null
      set({
        agents: primaryAgents,
        models,
        selectedAgent: defaultAgent?.name ?? null,
        selectedModel,
        recentModels: recent,
        loaded: true,
      })
    } catch {
      /* ignore */
    }
  },
  cycleAgent: () => {
    const { agents, selectedAgent } = get()
    if (agents.length === 0) return
    const idx = agents.findIndex((a) => a.name === selectedAgent)
    const next = agents[(idx + 1) % agents.length]
    set({ selectedAgent: next.name })
  },
  selectModel: (m) => {
    const prev = get().recentModels
    const next = [m, ...prev.filter((x) => !(x.providerID === m.providerID && x.modelID === m.modelID))].slice(0, MAX_RECENT)
    saveRecent(next)
    set({ selectedModel: m, recentModels: next })
  },
  attachFile: (f) => set((s) => {
    if (s.attachedFiles.some((x) => x.path === f.path)) return s
    return { attachedFiles: [...s.attachedFiles, f] }
  }),
  detachFile: (path) => set((s) => ({ attachedFiles: s.attachedFiles.filter((x) => x.path !== path) })),
  clearFiles: () => set({ attachedFiles: [] }),
}))
