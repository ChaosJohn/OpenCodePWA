import { create } from "zustand"
import { readJSON, writeJSON } from "@/lib/storage"

export type ToolWidgetState = "oneline" | "compact" | "expanded"

export interface DefaultModelRef {
  providerID: string
  modelID: string
}

export interface SettingsState {
  oledBlack: boolean
  messageFontSize: number
  codeFontSize: number
  showLineNumbers: boolean
  enterToSend: boolean
  expandReasoning: boolean
  toolWidgetDefaultState: ToolWidgetState
  autoReconnect: boolean
  reconnectTimeout: number
  notificationsEnabled: boolean
  notifyPermissions: boolean
  notifyQuestions: boolean
  notifyOnCompletion: boolean
  defaultModel: DefaultModelRef | null
  loadAllMessages: boolean
  initialMessageCount: number
  loadMoreCount: number
  set: <K extends keyof Settings>(k: K, v: Settings[K]) => void
}

type Settings = Omit<SettingsState, "set">

const DEFAULTS: Settings = {
  oledBlack: false,
  messageFontSize: 14,
  codeFontSize: 12,
  showLineNumbers: true,
  enterToSend: false,
  expandReasoning: false,
  toolWidgetDefaultState: "compact",
  autoReconnect: true,
  reconnectTimeout: 45,
  notificationsEnabled: true,
  notifyPermissions: true,
  notifyQuestions: true,
  notifyOnCompletion: false,
  defaultModel: null,
  loadAllMessages: false,
  initialMessageCount: 10,
  loadMoreCount: 10,
}

const LS = "p4oc.settings"
const stored = readJSON<Partial<Settings>>(LS, {})

export const useSettingsStore = create<SettingsState>((set) => ({
  ...DEFAULTS,
  ...stored,
  set: (k, v) => {
    set({ [k]: v } as Pick<SettingsState, typeof k>)
    const { set: _set, ...rest } = useSettingsStore.getState()
    writeJSON(LS, rest)
  },
}))

export function getSettings(): Settings {
  const { set: _set, ...rest } = useSettingsStore.getState()
  return rest
}
