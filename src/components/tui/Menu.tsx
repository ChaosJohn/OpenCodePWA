import { useEffect, useRef, useState, type ReactNode } from "react"

export interface MenuItem {
  label: string
  onSelect: () => void
  disabled?: boolean
  danger?: boolean
  hint?: string
}

export function Menu({ trigger, items }: { trigger: ReactNode; items: MenuItem[] }) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const onDoc = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener("mousedown", onDoc)
    return () => document.removeEventListener("mousedown", onDoc)
  }, [open])

  return (
    <div ref={ref} style={{ position: "relative" }}>
      <button className="oc-btn" style={{ height: 28, padding: "0 8px" }} onClick={() => setOpen((v) => !v)} aria-expanded={open}>
        {trigger}
      </button>
      {open ? (
        <div
          style={{
            position: "absolute",
            right: 0,
            top: "100%",
            marginTop: 2,
            minWidth: 180,
            background: "var(--oc-bg-element)",
            border: "1px solid var(--oc-border)",
            zIndex: 50,
          }}
        >
          {items.map((it) => (
            <button
              key={it.label}
              disabled={it.disabled}
              onClick={() => {
                setOpen(false)
                if (!it.disabled) it.onSelect()
              }}
              style={{
                display: "block",
                width: "100%",
                textAlign: "left",
                padding: "var(--oc-space-2) var(--oc-space-3)",
                color: it.danger ? "var(--oc-error)" : "var(--oc-text)",
                borderBottom: "1px solid var(--oc-border)",
              }}
            >
              <div>{it.label}</div>
              {it.hint ? <div className="oc-muted" style={{ fontSize: 10 }}>{it.hint}</div> : null}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  )
}
