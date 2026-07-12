import { useState } from "react"
import type { MessageWrapperDto, PartDto } from "@/lib/types"
import { Markdown } from "@/markdown"
import { StatusDot } from "@/components/tui"
import { useSettingsStore, type ToolWidgetState } from "@/store/settings"

function ToolPart({ part, defaultState }: { part: PartDto; defaultState: ToolWidgetState }) {
  const state = part.state
  const status = state?.status ?? "pending"
  const dot = status === "running" ? "busy" : status === "completed" ? "idle" : status === "error" ? "error" : "muted"
  const title = state?.title ?? part.tool ?? "tool"
  const input = state?.raw ?? (state?.input ? JSON.stringify(state.input, null, 2) : null)
  const output = state?.output ?? null
  const err = state?.error ?? null
  const [mode, setMode] = useState<ToolWidgetState>(defaultState)
  const collapsed = mode === "oneline"
  const compact = mode === "compact"
  return (
    <div className="oc-part-tool">
      <div className="oc-part-tool-head" style={{ cursor: "pointer" }} onClick={() => setMode(collapsed ? "compact" : "oneline")}>
        <StatusDot kind={dot} />
        <strong>{part.tool ?? "tool"}</strong>
        <span className="oc-muted" style={{ fontSize: 11, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{title}</span>
        {state?.time?.start ? <span className="oc-muted" style={{ fontSize: 10 }}>· {new Date(state.time.start).toLocaleTimeString()}</span> : null}
        <button type="button" className="oc-muted" style={{ marginLeft: "auto", fontSize: 10, background: "none", border: "none", color: "var(--oc-text-muted)", cursor: "pointer" }} onClick={(e) => { e.stopPropagation(); setMode(mode === "expanded" ? "compact" : "expanded") }}>
          {mode === "expanded" ? "collapse" : "expand"}
        </button>
      </div>
      {collapsed ? null : (
        <>
          {input ? <pre className="oc-part-tool-out" style={{ display: compact && output ? "none" : "block" }}>{input}</pre> : null}
          {output ? <pre className="oc-part-tool-out">{output}</pre> : null}
          {err ? <div className="oc-part-error">{err}</div> : null}
        </>
      )}
    </div>
  )
}

function ReasoningPart({ text, expandByDefault }: { text: string; expandByDefault: boolean }) {
  const [open, setOpen] = useState(expandByDefault)
  return (
    <div className="oc-part-reasoning-wrap">
      <button type="button" className="oc-part-reasoning-toggle" onClick={() => setOpen((o) => !o)} style={{ background: "none", border: "none", color: "var(--oc-text-muted)", cursor: "pointer", fontSize: 11, padding: 0 }}>
        {open ? "▼" : "▶"} reasoning
      </button>
      {open ? <div className="oc-part-reasoning">{text}</div> : null}
    </div>
  )
}

function PartView({ part, toolDefault, expandReasoning }: { part: PartDto; toolDefault: ToolWidgetState; expandReasoning: boolean }) {
  switch (part.type) {
    case "text":
      if (part.synthetic) return <Markdown>{part.text ?? ""}</Markdown>
      return <div className="oc-part-text"><Markdown>{part.text ?? ""}</Markdown></div>
    case "reasoning":
      return <ReasoningPart text={part.text ?? ""} expandByDefault={expandReasoning} />
    case "tool":
      return <ToolPart part={part} defaultState={toolDefault} />
    case "step-start":
      return <div className="oc-muted" style={{ fontSize: 11 }}>— step start —</div>
    case "step-finish":
      return <div className="oc-muted" style={{ fontSize: 11 }}>— step finish{part.reason ? ` · ${part.reason}` : ""} —</div>
    case "retry":
      return <div className="oc-muted" style={{ fontSize: 11 }}>retry · attempt {part.attempt ?? "?"}{part.error ? ` · ${part.error.name}` : ""}</div>
    case "file":
      return (
        <div className="oc-part-tool">
          <div className="oc-part-tool-head"><StatusDot kind="muted" /><strong>file</strong>{part.filename ? <span className="oc-muted" style={{ fontSize: 11 }}>{part.filename}</span> : null}</div>
          {part.url ? <a href={part.url} target="_blank" rel="noreferrer noopener">{part.filename ?? part.url}</a> : null}
        </div>
      )
    case "patch":
      return <div className="oc-muted" style={{ fontSize: 11 }}>patch · {(part.files ?? []).length} files</div>
    case "compaction":
      return <div className="oc-muted" style={{ fontSize: 11 }}>context compacted{part.auto ? " (auto)" : ""}</div>
    case "subtask":
      return <div className="oc-muted" style={{ fontSize: 11 }}>subtask · {part.agent ?? "?"}{part.description ? ` · ${part.description}` : ""}</div>
    default:
      return null
  }
}

export function MessageView({ wrapper }: { wrapper: MessageWrapperDto }) {
  const info = wrapper.info
  const role = info.role === "user" ? "user" : "assistant"
  const tokens = info.tokens ? `· ${info.tokens.input}/${info.tokens.output} tok` : null
  const cost = info.cost != null ? `· $${info.cost.toFixed(4)}` : null
  const model = info.modelID ?? info.model?.modelID ?? null
  const toolDefault = useSettingsStore((s) => s.toolWidgetDefaultState)
  const expandReasoning = useSettingsStore((s) => s.expandReasoning)
  return (
    <div className={`oc-msg ${role}`}>
      <div className="oc-msg-head">
        <strong>{role === "user" ? "you" : info.agent ?? "assistant"}</strong>
        <span className="oc-muted">· {new Date(info.time.created).toLocaleTimeString()}</span>
        {model ? <span className="oc-muted">{model}</span> : null}
      </div>
      <div className="oc-msg-body">
        {wrapper.parts.map((p) => (
          <div key={p.id} style={{ marginBottom: wrapper.parts.length > 1 ? "var(--oc-space-2)" : 0 }}>
            <PartView part={p} toolDefault={toolDefault} expandReasoning={expandReasoning} />
          </div>
        ))}
        {info.error ? <div className="oc-part-error">{info.error.name}</div> : null}
      </div>
      {(tokens || cost) ? (
        <div className="oc-msg-meta">
          {tokens ? <span>{tokens}</span> : null}
          {cost ? <span>{cost}</span> : null}
        </div>
      ) : null}
    </div>
  )
}
