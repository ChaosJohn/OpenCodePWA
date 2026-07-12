import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react"
import { applyTheme, BUNDLED_THEMES, loadTheme, resolveMode, type ThemeDef, type ThemeMode, type ThemeMeta } from "./themes"

interface ThemeContextValue {
  themes: ThemeMeta[]
  themeId: string
  mode: ThemeMode
  oledBlack: boolean
  setThemeId: (id: string) => void
  setMode: (mode: ThemeMode) => void
  setOledBlack: (v: boolean) => void
  ready: boolean
  error: string | null
}

const ThemeContext = createContext<ThemeContextValue | null>(null)

const LS_THEME = "p4oc.themeId"
const LS_MODE = "p4oc.themeMode"
const LS_OLED = "p4oc.oledBlack"

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [themeId, setThemeIdState] = useState<string>(() => localStorage.getItem(LS_THEME) ?? "opencode")
  const [mode, setModeState] = useState<ThemeMode>(() => (localStorage.getItem(LS_MODE) as ThemeMode | null) ?? "dark")
  const [oledBlack, setOledState] = useState<boolean>(() => localStorage.getItem(LS_OLED) === "1")
  const [ready, setReady] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const [resolvedMode, setResolvedMode] = useState<"dark" | "light">(() => resolveMode(mode))

  useEffect(() => {
    if (mode !== "system") {
      setResolvedMode(mode)
      return
    }
    const mq = window.matchMedia("(prefers-color-scheme: dark)")
    const update = () => setResolvedMode(mq.matches ? "dark" : "light")
    update()
    mq.addEventListener("change", update)
    return () => mq.removeEventListener("change", update)
  }, [mode])

  useEffect(() => {
    let cancelled = false
    setError(null)
    loadTheme(themeId)
      .then((def: ThemeDef) => {
        if (cancelled) return
        applyTheme(def, resolvedMode, oledBlack)
        setReady(true)
      })
      .catch((e: unknown) => {
        if (cancelled) return
        setError(e instanceof Error ? e.message : String(e))
        setReady(true)
      })
    return () => {
      cancelled = true
    }
  }, [themeId, resolvedMode, oledBlack])

  const setThemeId = useCallback((id: string) => {
    localStorage.setItem(LS_THEME, id)
    setThemeIdState(id)
  }, [])

  const setMode = useCallback((m: ThemeMode) => {
    localStorage.setItem(LS_MODE, m)
    setModeState(m)
  }, [])

  const setOledBlack = useCallback((v: boolean) => {
    localStorage.setItem(LS_OLED, v ? "1" : "0")
    setOledState(v)
  }, [])

  const value = useMemo<ThemeContextValue>(
    () => ({ themes: BUNDLED_THEMES, themeId, mode, oledBlack, setThemeId, setMode, setOledBlack, ready, error }),
    [themeId, mode, oledBlack, setThemeId, setMode, setOledBlack, ready, error],
  )

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext)
  if (!ctx) throw new Error("useTheme must be used within ThemeProvider")
  return ctx
}
