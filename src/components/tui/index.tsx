import { useState, type ButtonHTMLAttributes, type ReactNode } from "react"
import { IconChevronRight } from "./icons"

export type DotKind = "idle" | "busy" | "input" | "error" | "muted" | "disconnected"

export function StatusDot({ kind, title }: { kind: DotKind; title?: string }) {
  return <span className={`oc-dot ${kind}`} title={title} role="status" />
}

export function Panel({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={`oc-panel ${className ?? ""}`}>{children}</div>
}

type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "default" | "primary" | "danger"
  children: ReactNode
}

export function Button({ variant = "default", className, children, ...rest }: BtnProps) {
  const v = variant === "primary" ? "primary" : variant === "danger" ? "danger" : ""
  return (
    <button className={`oc-btn ${v} ${className ?? ""}`} {...rest}>
      {children}
    </button>
  )
}

export function TopBar({ left, right, title }: { left?: ReactNode; right?: ReactNode; title?: ReactNode }) {
  return (
    <div className="oc-topbar">
      <div className="oc-row" style={{ flex: 1, minWidth: 0, gap: "var(--oc-space-2)" }}>
        {left}
        {title ? <strong style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{title}</strong> : null}
      </div>
      <div className="oc-row">{right}</div>
    </div>
  )
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="oc-empty">{children}</div>
}

export function Row({ children, onClick, className }: { children: ReactNode; onClick?: () => void; className?: string }) {
  return (
    <div className={`oc-row ${onClick ? "clickable" : ""} ${className ?? ""}`} onClick={onClick} role={onClick ? "button" : undefined}>
      {children}
    </div>
  )
}

export function Divider() {
  return <hr className="oc-divider" />
}

export function ChevronRight() {
  return <IconChevronRight style={{ color: "var(--oc-text-muted)", flex: "0 0 auto" }} />
}

export function Banner({ kind, children }: { kind: "error" | "info"; children: ReactNode }) {
  return <div className={`oc-banner ${kind}`}>{children}</div>
}

export function Spinner() {
  return <span className="oc-spinner" />
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="oc-input-row">
      <span>{label}</span>
      {children}
    </label>
  )
}

export function Toggle({ checked, onChange, label, desc }: { checked: boolean; onChange: (v: boolean) => void; label?: string; desc?: string }) {
  return (
    <div className="oc-toggle-row">
      {(label || desc) ? (
        <span className="oc-toggle-text">
          {label ? <span className="oc-toggle-label">{label}</span> : null}
          {desc ? <span className="oc-muted oc-toggle-desc">{desc}</span> : null}
        </span>
      ) : null}
      <button type="button" role="switch" aria-checked={checked} className={`oc-toggle ${checked ? "on" : ""}`} onClick={() => onChange(!checked)}>
        <span className="oc-toggle-knob" />
      </button>
    </div>
  )
}

export function Stepper({ value, min, max, step = 1, onChange, label, unit }: {
  value: number
  min: number
  max: number
  step?: number
  onChange: (v: number) => void
  label?: string
  unit?: string
}) {
  const clamp = (v: number) => Math.max(min, Math.min(max, v))
  return (
    <div className="oc-stepper-row">
      {label ? <span className="oc-stepper-label">{label}</span> : null}
      <div className="oc-stepper">
        <button type="button" onClick={() => onChange(clamp(value - step))} disabled={value <= min}>–</button>
        <span className="oc-stepper-value">{value}{unit ? ` ${unit}` : ""}</span>
        <button type="button" onClick={() => onChange(clamp(value + step))} disabled={value >= max}>+</button>
      </div>
    </div>
  )
}

export interface SegOption<T extends string> { value: T; label: string }

export function Segmented<T extends string>({ value, options, onChange, label }: {
  value: T
  options: SegOption<T>[]
  onChange: (v: T) => void
  label?: string
}) {
  return (
    <div className="oc-seg-row">
      {label ? <span className="oc-seg-label">{label}</span> : null}
      <div className="oc-seg">
        {options.map((o) => (
          <button key={o.value} type="button" className={value === o.value ? "active" : ""} onClick={() => onChange(o.value)}>{o.label}</button>
        ))}
      </div>
    </div>
  )
}

export function Section({ title, children, desc, collapsible, defaultOpen }: {
  title: string
  children: ReactNode
  desc?: string
  collapsible?: boolean
  defaultOpen?: boolean
}) {
  const [open, setOpen] = useState(collapsible ? (defaultOpen ?? false) : true)
  const [everOpened, setEverOpened] = useState(open)
  if (!collapsible) {
    return (
      <section className="oc-panel" style={{ padding: "var(--oc-space-4)" }}>
        <strong style={{ display: "block", marginBottom: "var(--oc-space-2)" }}>{title}</strong>
        {desc ? <p className="oc-muted" style={{ fontSize: 12, margin: "0 0 var(--oc-space-3)" }}>{desc}</p> : null}
        <div style={{ display: "flex", flexDirection: "column", gap: "var(--oc-space-3)" }}>{children}</div>
      </section>
    )
  }
  const toggle = () => {
    setOpen((v) => {
      const n = !v
      if (n) setEverOpened(true)
      return n
    })
  }
  return (
    <section className="oc-panel" style={{ padding: "var(--oc-space-4)" }}>
      <div className="oc-row clickable" style={{ alignItems: "center", gap: "var(--oc-space-2)" }} onClick={toggle} role="button">
        <IconChevronRight width={14} height={14} style={{ flex: "0 0 auto", color: "var(--oc-text-muted)", transform: open ? "rotate(90deg)" : "none", transition: "transform 0.12s" }} />
        <strong style={{ flex: 1, minWidth: 0 }}>{title}</strong>
      </div>
      {everOpened ? (
        <div style={{ display: open ? "flex" : "none", flexDirection: "column", gap: "var(--oc-space-3)", marginTop: "var(--oc-space-3)" }}>
          {desc ? <p className="oc-muted" style={{ fontSize: 12, margin: 0 }}>{desc}</p> : null}
          {children}
        </div>
      ) : null}
    </section>
  )
}
