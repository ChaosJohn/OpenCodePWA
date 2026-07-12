import { useEffect, useState } from "react"
import { useNavigate, useParams } from "react-router-dom"
import { useConnectionStore, getWorkspace } from "@/store/connection"
import { Button, Empty, StatusDot, TopBar } from "@/components/tui"
import { IconBack, IconFiles, IconRefresh } from "@/components/tui/icons"
import { CodeBlock } from "@/markdown"
import type { FileContentDto, FileNodeDto } from "@/lib/types"

function ext(path: string): string {
  const m = /\.([a-zA-Z0-9]+)$/.exec(path)
  return m ? m[1].toLowerCase() : ""
}

const LANG_MAP: Record<string, string> = {
  ts: "typescript", tsx: "tsx", js: "javascript", jsx: "jsx", json: "json",
  py: "python", go: "go", rs: "rust", rb: "ruby", java: "java", kt: "kotlin",
  md: "markdown", sh: "bash", bash: "bash", yml: "yaml", yaml: "yaml",
  toml: "toml", html: "html", css: "css", scss: "scss", sql: "sql",
  c: "c", h: "c", cpp: "cpp", cc: "cpp", hpp: "cpp", php: "php", swift: "swift",
  xml: "xml", ini: "ini", env: "bash", txt: "text",
}

export function FilesScreen() {
  const navigate = useNavigate()
  const params = useParams()
  const pathParam = (params["*"] ?? "").trim()
  const [nodes, setNodes] = useState<FileNodeDto[] | null>(null)
  const [content, setContent] = useState<FileContentDto | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const api = useConnectionStore((s) => s.api)
  const workspace = useConnectionStore((s) => s.workspace)

  const isDir = pathParam === "" || pathParam.endsWith("/")
  const viewingDir = isDir

  useEffect(() => {
    if (!api) return
    setError(null)
    setLoading(true)
    setContent(null)
    setNodes(null)
    const path = pathParam || ""
    if (path === "" || path.endsWith("/")) {
      api.listFiles(path, getWorkspace())
        .then((list) => { setNodes(list ?? []); setLoading(false) })
        .catch((e) => { setError(e instanceof Error ? e.message : String(e)); setLoading(false) })
    } else {
      api.readFile(path, getWorkspace())
        .then((c) => { setContent(c); setLoading(false) })
        .catch((e) => { setError(e instanceof Error ? e.message : String(e)); setLoading(false) })
    }
  }, [pathParam, api, workspace])

  const segments = pathParam ? pathParam.split("/").filter(Boolean) : []

  return (
    <>
      <TopBar
        left={
          pathParam ? (
            <Button onClick={() => navigate(segments.slice(0, -1).join("/") ? `/files/${segments.slice(0, -1).join("/")}` : "/files")} aria-label="Up"><IconBack /></Button>
          ) : <IconFiles />
        }
        title={<span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{pathParam || "/"}</span>}
        right={<Button onClick={() => { setNodes(null); setContent(null); }} disabled={loading} aria-label="Refresh"><IconRefresh /></Button>}
      />
      <div className="oc-content">
        <div style={{ padding: "var(--oc-space-2) var(--oc-space-4)", borderBottom: "1px solid var(--oc-border)", display: "flex", gap: 4, flexWrap: "wrap", fontSize: 12 }}>
          <button className="oc-btn" style={{ height: 24, padding: "0 8px" }} onClick={() => navigate("/files")}>/</button>
          {segments.map((seg, i) => {
            const sub = segments.slice(0, i + 1).join("/")
            return (
              <span key={i} style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
                <button className="oc-btn" style={{ height: 24, padding: "0 8px" }} onClick={() => navigate(`/files/${sub}${i < segments.length - 1 ? "/" : ""}`)}>{seg}</button>
                {i < segments.length - 1 ? <span className="oc-muted">/</span> : null}
              </span>
            )
          })}
        </div>

        {error ? <div className="oc-banner error" style={{ margin: "var(--oc-space-4)" }}>{error}</div> : null}
        {loading ? (
          <Empty><StatusDot kind="busy" /> Loading…</Empty>
        ) : viewingDir ? (
          nodes && nodes.length === 0 ? (
            <Empty>Empty directory.</Empty>
          ) : nodes ? (
            <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>
              {nodes.map((n) => (
                <li key={n.path} style={{ borderBottom: "1px solid var(--oc-border)" }}>
                  <div className="oc-row clickable" style={{ padding: "var(--oc-space-2) var(--oc-space-4)" }} onClick={() => navigate(`/files/${n.path}${n.type === "directory" ? "/" : ""}`)}>
                    {n.type === "directory" ? <strong style={{ color: "var(--oc-secondary)" }}>{n.name}/</strong> : <span>{n.name}</span>}
                    {n.ignored ? <span className="oc-muted" style={{ fontSize: 10 }}>ignored</span> : null}
                  </div>
                </li>
              ))}
            </ul>
          ) : null
        ) : content ? (
          <div style={{ padding: "var(--oc-space-3) var(--oc-space-4)" }}>
            <div className="oc-msg-meta" style={{ marginBottom: "var(--oc-space-2)" }}>
              {content.mimeType ? <span>{content.mimeType}</span> : null}
              {content.encoding ? <span>{content.encoding}</span> : null}
              {content.hash ? <span className="oc-muted">{content.hash.slice(0, 12)}</span> : null}
            </div>
            {content.encoding === "base64" ? (
              <Empty>Binary file (base64, {content.content.length} bytes).</Empty>
            ) : (
              <CodeBlock code={content.content} lang={LANG_MAP[ext(pathParam)] ?? "text"} />
            )}
          </div>
        ) : null}
      </div>
    </>
  )
}
