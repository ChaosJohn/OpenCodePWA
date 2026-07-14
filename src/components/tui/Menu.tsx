import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react"
import { createPortal } from "react-dom"

export interface MenuItem {
  label: string
  onSelect: () => void
  disabled?: boolean
  danger?: boolean
  hint?: string
}

export function Menu({ trigger, items, placement = "bottom" }: { trigger: ReactNode; items: MenuItem[]; placement?: "bottom" | "top" }) {
  const [open, setOpen] = useState(false)
  const [pos, setPos] = useState<{ top: number; left: number; flipUp: boolean } | null>(null)
  const btnRef = useRef<HTMLButtonElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    if (!open || !btnRef.current) return
    const r = btnRef.current.getBoundingClientRect()
    const menuH = menuRef.current?.offsetHeight ?? 160
    const spaceAbove = r.top
    const spaceBelow = window.innerHeight - r.bottom
    const wantUp = placement === "top"
    const flipUp = wantUp ? true : spaceBelow < menuH + 4 && spaceAbove > spaceBelow
    const top = flipUp ? Math.max(2, r.top - menuH - 2) : r.bottom + 2
    const left = Math.min(r.left, window.innerWidth - 200)
    setPos({ top, left, flipUp })
  }, [open, placement])

  useEffect(() => {
    if (!open) return
    const onDoc = (e: MouseEvent) => {
      if (btnRef.current?.contains(e.target as Node)) return
      if (menuRef.current?.contains(e.target as Node)) return
      setOpen(false)
    }
    const onScroll = () => setOpen(false)
    const onResize = () => setOpen(false)
    document.addEventListener("mousedown", onDoc)
    window.addEventListener("scroll", onScroll, true)
    window.addEventListener("resize", onResize)
    return () => {
      document.removeEventListener("mousedown", onDoc)
      window.removeEventListener("scroll", onScroll, true)
      window.removeEventListener("resize", onResize)
    }
  }, [open])

  return (
    <div style={{ position: "relative" }}>
      <button
        ref={btnRef}
        className="oc-btn"
        style={{ height: 28, padding: "0 8px" }}
        onClick={(e) => { e.stopPropagation(); setOpen((v) => !v) }}
        aria-expanded={open}
      >
        {trigger}
      </button>
      {open && pos
        ? createPortal(
            <div
              ref={menuRef}
              style={{
                position: "fixed",
                top: pos.top,
                left: pos.left,
                minWidth: 180,
                background: "var(--oc-bg-element)",
                border: "1px solid var(--oc-border)",
                zIndex: 1000,
              }}
            >
              {items.map((it) => (
                <button
                  key={it.label}
                  disabled={it.disabled}
                  onClick={(e) => {
                    e.stopPropagation()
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
            </div>,
            document.body,
          )
        : null}
    </div>
  )
}
