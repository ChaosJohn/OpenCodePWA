import { useState, useEffect } from "react"
import { useChatInputStore, type ModelRef } from "@/store/chatInput"
import { IconClose } from "@/components/tui/icons"

export function ModelAgentBar() {
  const agents = useChatInputStore((s) => s.agents)
  const selectedAgent = useChatInputStore((s) => s.selectedAgent)
  const models = useChatInputStore((s) => s.models)
  const selectedModel = useChatInputStore((s) => s.selectedModel)
  const recentModels = useChatInputStore((s) => s.recentModels)
  const cycleAgent = useChatInputStore((s) => s.cycleAgent)
  const selectModel = useChatInputStore((s) => s.selectModel)

  const [pickerOpen, setPickerOpen] = useState(false)
  const [search, setSearch] = useState("")

  useEffect(() => {
    if (!pickerOpen) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setPickerOpen(false)
    }
    document.addEventListener("keydown", onKey)
    return () => document.removeEventListener("keydown", onKey)
  }, [pickerOpen])

  const agentLabel = `@${(selectedAgent ?? "build").toLowerCase()}`
  const agentColor = selectedAgent === "build" ? "var(--oc-info, var(--oc-primary))"
    : selectedAgent === "plan" ? "var(--oc-accent, var(--oc-primary))"
    : "var(--oc-text-muted)"

  const selectedModelName = models.find((m) => m.providerID === selectedModel?.providerID && m.modelID === selectedModel?.modelID)?.name ?? selectedModel?.modelID ?? "Select Model"

  const isRecent = (m: ModelRef): boolean => recentModels.some((r) => r.providerID === m.providerID && r.modelID === m.modelID)
  const recentIdx = (m: ModelRef): number => recentModels.findIndex((r) => r.providerID === m.providerID && r.modelID === m.modelID)

  const q = search.trim().toLowerCase()
  const filtered = models.filter((m) => {
    if (!q) return true
    return m.name.toLowerCase().includes(q) || m.providerID.toLowerCase().includes(q) || m.providerName.toLowerCase().includes(q)
  })
  const sorted = [...filtered].sort((a, b) => {
    const ar = isRecent(a) ? 1 : 0
    const br = isRecent(b) ? 1 : 0
    if (ar !== br) return br - ar
    const ai = recentIdx(a)
    const bi = recentIdx(b)
    if (ai !== -1 && bi !== -1) return ai - bi
    if (ai !== -1) return -1
    if (bi !== -1) return 1
    return a.name.localeCompare(b.name)
  })

  const showAgent = agents.length > 0
  const showModel = models.length > 0
  const showDivider = showAgent && showModel

  return (
    <div className="oc-model-bar">
      {showAgent ? (
        <button
          onClick={cycleAgent}
          className="oc-chip"
          style={{ color: agentColor, borderColor: agentColor, background: `color-mix(in srgb, ${agentColor} 10%, transparent)` }}
        >
          {agentLabel}
        </button>
      ) : null}

      {showDivider ? <span className="oc-vdiv" /> : null}

      {showModel ? (
        <button onClick={() => setPickerOpen(true)} className="oc-chip">
          <span>{selectedModelName}</span>
          <span className="oc-muted" style={{ fontSize: 9, lineHeight: 1 }}>▾</span>
        </button>
      ) : null}

      {pickerOpen ? (
        <ModelPickerModal
          models={sorted}
          selectedModel={selectedModel}
          isRecent={isRecent}
          search={search}
          onSearch={setSearch}
          onPick={(m) => { selectModel(m); setPickerOpen(false); setSearch("") }}
          onClose={() => { setPickerOpen(false); setSearch("") }}
        />
      ) : null}
    </div>
  )
}

interface PickerProps {
  models: ReturnType<typeof useChatInputStore.getState>["models"]
  selectedModel: ModelRef | null
  isRecent: (m: ModelRef) => boolean
  search: string
  onSearch: (v: string) => void
  onPick: (m: ModelRef) => void
  onClose: () => void
}

function ModelPickerModal({ models, selectedModel, isRecent, search, onSearch, onPick, onClose }: PickerProps) {
  return (
    <div className="oc-modal-overlay" onClick={onClose}>
      <div className="oc-modal-panel" onClick={(e) => e.stopPropagation()}>
        <div className="oc-modal-header">
          <strong>[ Select Model ]</strong>
          <button className="oc-chip" style={{ height: 24, padding: "0 var(--oc-space-2)" }} onClick={onClose} aria-label="Close">
            <IconClose width={12} height={12} />
          </button>
        </div>
        <div className="oc-modal-search">
          <span className="oc-muted" style={{ fontFamily: "var(--oc-font-mono, monospace)" }}>/</span>
          <input
            value={search}
            onChange={(e) => onSearch(e.target.value)}
            placeholder="Search models…"
            className="oc-modal-search-input"
          />
          {search ? (
            <button
              onClick={() => onSearch("")}
              style={{ border: "none", background: "none", color: "var(--oc-text-muted)", cursor: "pointer", padding: 0, fontSize: 12, lineHeight: 1 }}
              aria-label="Clear"
            >×</button>
          ) : null}
        </div>
        <div className="oc-modal-list">
          {models.length === 0 ? (
            <div className="oc-muted" style={{ padding: "var(--oc-space-4)", textAlign: "center", fontSize: 12 }}>-- no models found --</div>
          ) : (
            models.map((m) => {
              const active = m.providerID === selectedModel?.providerID && m.modelID === selectedModel?.modelID
              const recent = isRecent(m)
              return (
                <button
                  key={`${m.providerID}/${m.modelID}`}
                  onClick={() => onPick({ providerID: m.providerID, modelID: m.modelID })}
                  className={`oc-model-item${active ? " active" : ""}`}
                >
                  <span className="oc-model-item-marker">{active ? "▸" : " "}</span>
                  <span className="oc-model-item-body">
                    <span className="oc-model-item-name">
                      <span style={{ fontWeight: 600 }}>{m.name}</span>
                      {recent ? <span style={{ marginLeft: 6, color: "var(--oc-accent, var(--oc-primary))", fontSize: 9 }}>◷</span> : null}
                    </span>
                    <span className="oc-model-item-meta oc-muted">
                      {m.providerName}{m.contextLength ? ` · ${Math.round(m.contextLength / 1000)}k` : ""}
                    </span>
                  </span>
                </button>
              )
            })
          )}
        </div>
        <div className="oc-modal-footer">
          <span className="oc-muted">{models.length} model{models.length === 1 ? "" : "s"}</span>
        </div>
      </div>
    </div>
  )
}
