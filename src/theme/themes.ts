export type ThemeMode = "system" | "dark" | "light"

export function resolveMode(mode: ThemeMode): "dark" | "light" {
  if (mode !== "system") return mode
  if (typeof window !== "undefined" && window.matchMedia) {
    return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light"
  }
  return "dark"
}

export interface ThemeDef {
  defs: Record<string, string>
  theme: Record<string, string | { dark: string; light: string }>
}

export interface ThemeMeta {
  id: string
  name: string
}

export const BUNDLED_THEMES: ThemeMeta[] = [
  { id: "opencode", name: "OpenCode" },
  { id: "catppuccin", name: "Catppuccin" },
  { id: "catppuccin-frappe", name: "Catppuccin Frappé" },
  { id: "catppuccin-macchiato", name: "Catppuccin Macchiato" },
  { id: "dracula", name: "Dracula" },
  { id: "gruvbox", name: "Gruvbox" },
  { id: "nord", name: "Nord" },
  { id: "tokyonight", name: "Tokyo Night" },
  { id: "xterm", name: "XTerm" },
  { id: "hotdogstand", name: "Hotdog Stand" },
]

const cache = new Map<string, ThemeDef>()

export async function loadTheme(id: string): Promise<ThemeDef> {
  const cached = cache.get(id)
  if (cached) return cached
  const res = await fetch(`${import.meta.env.BASE_URL}themes/${id}.json`)
  if (!res.ok) throw new Error(`Failed to load theme '${id}' (HTTP ${res.status})`)
  const def = (await res.json()) as ThemeDef
  cache.set(id, def)
  return def
}

function kebab(token: string): string {
  return token.replace(/([a-z0-9])([A-Z])/g, "$1-$2").toLowerCase()
}

const TOKEN_ALIAS: Record<string, string> = {
  background: "bg",
  backgroundPanel: "bg-panel",
  backgroundElement: "bg-element",
}

function cssVarName(token: string): string {
  return `--oc-${kebab(TOKEN_ALIAS[token] ?? token)}`
}

function resolveValue(ref: string, defs: Record<string, string>, seen: Set<string>): string {
  if (ref.startsWith("#")) return ref
  if (seen.has(ref)) return ref
  const v = defs[ref]
  if (!v) return ref
  seen.add(ref)
  return resolveValue(v, defs, seen)
}

export function applyTheme(def: ThemeDef, mode: "dark" | "light", oledBlack = false): void {
  const root = document.documentElement
  const vars: Record<string, string> = {}
  for (const [token, value] of Object.entries(def.theme)) {
    const ref = typeof value === "string" ? value : value[mode]
    const resolved = ref ? resolveValue(ref, def.defs, new Set()) : ""
    vars[cssVarName(token)] = resolved
  }
  for (const [k, v] of Object.entries(vars)) root.style.setProperty(k, v)
  if (oledBlack && mode === "dark") {
    root.style.setProperty("--oc-bg", "#000000")
    root.style.setProperty("--oc-bg-panel", "#000000")
    root.style.setProperty("--oc-bg-element", "#000000")
  }
  root.style.colorScheme = mode
  root.dataset.ocThemeMode = mode
}

export function clearTheme(): void {
  const root = document.documentElement
  for (let i = root.style.length - 1; i >= 0; i--) {
    const prop = root.style[i]
    if (prop.startsWith("--oc-")) root.style.removeProperty(prop)
  }
}
