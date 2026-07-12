import { useEffect, useState } from "react"
import { getApi } from "@/store/connection"
import { Button, Empty, StatusDot, TopBar } from "@/components/tui"
import { IconRefresh } from "@/components/tui/icons"
import type { AgentDto, ProviderDto, ProviderAuthMethodDto } from "@/lib/types"

function fmtCost(n: number | null | undefined): string {
  if (n == null) return "—"
  if (n === 0) return "0"
  return `$${n.toFixed(2)}/1k`
}

export function ProvidersPanel() {
  const [providers, setProviders] = useState<ProviderDto[] | null>(null)
  const [defaults, setDefaults] = useState<Record<string, string>>({})
  const [connected, setConnected] = useState<string[]>([])
  const [authMethods, setAuthMethods] = useState<Record<string, ProviderAuthMethodDto[]> | null>(null)
  const [agents, setAgents] = useState<AgentDto[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [toast, setToast] = useState<string | null>(null)
  const [open, setOpen] = useState<Set<string>>(new Set())
  const [showAll, setShowAll] = useState(false)

  function refresh() {
    const api = getApi()
    if (!api) return
    setLoading(true)
    setError(null)
    Promise.all([api.getProviders(), api.getAgents(), api.getProviderAuthMethods().catch(() => ({}))])
      .then(([p, a, am]) => {
        setProviders(p.all ?? [])
        setDefaults(p.default ?? {})
        setConnected(p.connected ?? [])
        setAgents(a ?? [])
        setAuthMethods(am ?? {})
      })
      .catch((e) => setError(e instanceof Error ? e.message : String(e)))
      .finally(() => setLoading(false))
  }

  useEffect(() => {
    refresh()
  }, [])

  function flash(msg: string) {
    setToast(msg)
    setTimeout(() => setToast(null), 3000)
  }

  async function authorize(providerId: string) {
    const api = getApi()
    if (!api) return
    try {
      const res = await api.authorizeProvider(providerId)
      if (res.url) {
        window.open(res.url, "_blank", "noopener,noreferrer")
        flash("Opened provider authorization page. Return here after approving.")
      } else {
        flash(res.instructions || "Authorization initiated.")
      }
    } catch (e) { flash(e instanceof Error ? e.message : String(e)) }
  }

  function toggle(id: string) {
    setOpen((prev) => {
      const n = new Set(prev)
      if (n.has(id)) n.delete(id)
      else n.add(id)
      return n
    })
  }

  return (
    <div>
      <div className="oc-row" style={{ justifyContent: "flex-end", marginBottom: "var(--oc-space-2)" }}>
        {providers && providers.length > 0 ? (
          <Button onClick={() => setShowAll((v) => !v)}>
            {showAll ? "Show available only" : `Show all (${providers.filter((p) => !connected.includes(p.id)).length} hidden)`}
          </Button>
        ) : null}
        <Button onClick={() => refresh()} disabled={loading} aria-label="Refresh"><IconRefresh /> Refresh</Button>
      </div>

      {error ? <div className="oc-banner error" style={{ marginBottom: "var(--oc-space-3)" }}>{error}</div> : null}
      {toast ? <div className="oc-banner info" style={{ marginBottom: "var(--oc-space-3)" }}>{toast}</div> : null}

      {loading && !providers ? (
        <Empty><StatusDot kind="busy" /> Loading…</Empty>
      ) : providers && providers.length === 0 ? (
        <Empty>No providers configured.</Empty>
      ) : providers ? (
        (() => {
          const visible = showAll ? providers : providers.filter((p) => connected.includes(p.id))
          if (visible.length === 0) {
            return (
              <Empty>
                No connected providers.{" "}
                <button className="oc-btn" style={{ height: 24, padding: "0 8px" }} onClick={() => setShowAll(true)}>Show all</button>
              </Empty>
            )
          }
          return (
            <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>
              {visible.map((p) => {
                const isConnected = connected.includes(p.id)
                const isDefault = defaults && Object.values(defaults).some((v) => v === p.id)
                return (
                  <li key={p.id} style={{ borderBottom: "1px solid var(--oc-border)" }}>
                    <div className="oc-row clickable" style={{ padding: "var(--oc-space-3) var(--oc-space-4)" }} onClick={() => toggle(p.id)}>
                      <StatusDot kind={isConnected ? "idle" : "muted"} title={isConnected ? "connected" : "not connected"} />
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                          {p.name} <span className="oc-muted" style={{ fontSize: 11}}>{p.id}</span>
                          {isDefault ? <span className="oc-muted" style={{ fontSize: 10, marginLeft: 6 }}>default</span> : null}
                        </div>
                        <div className="oc-muted" style={{ fontSize: 11 }}>
                          {p.source} · {Object.keys(p.models ?? {}).length} models
                        </div>
                      </div>
                      <span className="oc-muted">{open.has(p.id) ? "−" : "+"}</span>
                    </div>
                    {open.has(p.id) ? (
                      <div style={{ padding: "0 var(--oc-space-4) var(--oc-space-3)", borderTop: "1px solid var(--oc-border)", overflowX: "auto" }}>
                        {authMethods && (authMethods[p.id] ?? []).length > 0 ? (
                          <div className="oc-row" style={{ margin: "var(--oc-space-2) 0", flexWrap: "wrap" }}>
                            {(authMethods[p.id] ?? []).map((m) => (
                              <Button key={m.type} onClick={() => m.type === "oauth" && authorize(p.id)} disabled={m.type !== "oauth"}>
                                {m.type === "oauth" ? "Authorize (OAuth)" : "API key (server config)"}
                              </Button>
                            ))}
                          </div>
                        ) : null}
                        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12, marginTop: "var(--oc-space-2)" }}>
                          <thead>
                            <tr style={{ textAlign: "left", color: "var(--oc-text-muted)" }}>
                              <th style={{ padding: "2px 6px" }}>Model</th>
                              <th style={{ padding: "2px 6px" }}>Status</th>
                              <th style={{ padding: "2px 6px" }}>Context</th>
                              <th style={{ padding: "2px 6px" }}>In/Out · 1k</th>
                              <th style={{ padding: "2px 6px" }}>Caps</th>
                            </tr>
                          </thead>
                          <tbody>
                            {Object.values(p.models ?? {}).map((m) => (
                              <tr key={m.id} style={{ borderTop: "1px solid var(--oc-border)" }}>
                                <td style={{ padding: "2px 6px" }}>{m.name}</td>
                                <td style={{ padding: "2px 6px" }} className="oc-muted">{m.status ?? "—"}</td>
                                <td style={{ padding: "2px 6px" }} className="oc-muted">{m.contextLength ?? "—"}</td>
                                <td style={{ padding: "2px 6px" }} className="oc-muted">{fmtCost(m.inputCostPer1k)} / {fmtCost(m.outputCostPer1k)}</td>
                                <td style={{ padding: "2px 6px" }} className="oc-muted">
                                  {[
                                    m.supportsTools ? "tools" : "",
                                    m.supportsReasoning ? "reasoning" : "",
                                  ].filter(Boolean).join(" ") || "—"}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    ) : null}
                  </li>
                )
              })}
            </ul>
          )
        })()
      ) : null}

      {agents && agents.length > 0 ? (
        <section style={{ marginTop: "var(--oc-space-4)" }}>
          <strong style={{ display: "block", marginBottom: "var(--oc-space-2)" }}>Agents</strong>
          <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>
            {agents.map((a) => (
              <li key={a.name} className="oc-panel" style={{ padding: "var(--oc-space-2) var(--oc-space-3)", marginBottom: "var(--oc-space-2)" }}>
                <div className="oc-row" style={{ gap: "var(--oc-space-2)" }}>
                  <strong>{a.name}</strong>
                  {a.mode ? <span className="oc-muted" style={{ fontSize: 11 }}>{a.mode}</span> : null}
                  {a.builtIn ? <span className="oc-muted" style={{ fontSize: 10 }}>built-in</span> : null}
                  {a.model ? <span className="oc-muted" style={{ fontSize: 11, marginLeft: "auto" }}>{a.model.providerID}/{a.model.modelID}</span> : null}
                </div>
                {a.description ? <div className="oc-muted" style={{ fontSize: 12, marginTop: 4 }}>{a.description}</div> : null}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  )
}

export function ProvidersScreen() {
  return (
    <>
      <TopBar title="Providers & Agents" />
      <div className="oc-content">
        <div style={{ padding: "var(--oc-space-4)" }}>
          <p className="oc-muted" style={{ fontSize: 12, margin: "0 0 var(--oc-space-3) 0" }}>
            Read-only view of configured providers, models, and agents. Editing lives in the OpenCode config on the server.
          </p>
          <ProvidersPanel />
        </div>
      </div>
    </>
  )
}
