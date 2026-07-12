import { useEffect, useState } from "react"
import { useNavigate, useSearchParams } from "react-router-dom"
import { getApi } from "@/store/connection"
import { Empty, StatusDot, TopBar } from "@/components/tui"
import { Button } from "@/components/tui"

export function OAuthCallbackScreen() {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const [state, setState] = useState<"pending" | "ok" | "error">("pending")
  const [message, setMessage] = useState<string>("")

  const providerId = params.get("provider") ?? params.get("id") ?? params.get("provider_id") ?? ""
  const code = params.get("code")
  const st = params.get("state")

  useEffect(() => {
    const api = getApi()
    if (!api || !providerId) {
      setState("error")
      setMessage("Missing provider id in OAuth callback URL.")
      return
    }
    if (!code) {
      setState("error")
      setMessage("Missing authorization code in OAuth callback URL.")
      return
    }
    api
      .oauthCallback(providerId, { code, state: st })
      .then(() => {
        setState("ok")
        setMessage("Provider authorized. You can close this and return to the app.")
      })
      .catch((e) => {
        setState("error")
        setMessage(e instanceof Error ? e.message : String(e))
      })
  }, [providerId, code, st])

  return (
    <>
      <TopBar title="OAuth callback" />
      <div className="oc-content">
        <div style={{ padding: "var(--oc-space-4)", maxWidth: 560 }}>
          <p className="oc-muted" style={{ fontSize: 12 }}>
            Completing OAuth for provider <code>{providerId || "(unknown)"}</code>.
          </p>
          {state === "pending" ? (
            <Empty><StatusDot kind="busy" /> Exchanging authorization code…</Empty>
          ) : state === "ok" ? (
            <div className="oc-banner info">{message}</div>
          ) : (
            <div className="oc-banner error">{message}</div>
          )}
          <div className="oc-row" style={{ marginTop: "var(--oc-space-4)" }}>
            <Button variant="primary" onClick={() => navigate("/providers")}>Back to providers</Button>
            <Button onClick={() => navigate("/sessions")}>Go to sessions</Button>
          </div>
        </div>
      </div>
    </>
  )
}
