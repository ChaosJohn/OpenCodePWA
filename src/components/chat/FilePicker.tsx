import { useEffect, useRef, useState } from "react"
import { useConnectionStore } from "@/store/connection"
import { useChatInputStore } from "@/store/chatInput"
import { uploadFile, withOfishSession } from "@/lib/ofish"
import { Button } from "@/components/tui"
import { IconClose } from "@/components/tui/icons"
import type { FileNodeDto } from "@/lib/types"

interface UploadState {
  name: string
  total: number
  uploaded: number
  status: "uploading" | "done" | "error"
  error?: string
}

export function FilePickerDialog({ onClose }: { onClose: () => void }) {
  const api = useConnectionStore((s) => s.api)
  const workspace = useConnectionStore((s) => s.workspace)
  const attachFile = useChatInputStore((s) => s.attachFile)
  const [path, setPath] = useState("")
  const [nodes, setNodes] = useState<FileNodeDto[]>([])
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [loading, setLoading] = useState(false)
  const [uploads, setUploads] = useState<UploadState[]>([])
  const [uploading, setUploading] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!api) return
    setLoading(true)
    api.listFiles(path || ".", workspace ?? null)
      .then((list) => setNodes(list))
      .catch(() => setNodes([]))
      .finally(() => setLoading(false))
  }, [api, path, workspace, uploads])

  function toggle(file: FileNodeDto) {
    const key = file.path
    setSelected((prev) => {
      const next = new Set(prev)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
  }

  function attach() {
    for (const node of nodes) {
      if (selected.has(node.path) && node.type === "file") {
        attachFile({ path: node.path, name: node.name, absolute: node.absolute })
      }
    }
    onClose()
  }

  async function onFilesPicked(e: React.ChangeEvent<HTMLInputElement>) {
    if (!api || !e.target.files || e.target.files.length === 0) return
    const files = Array.from(e.target.files)
    e.target.value = ""
    setUploading(true)
    const newUploads: UploadState[] = files.map((f) => ({
      name: f.name,
      total: f.size,
      uploaded: 0,
      status: "uploading" as const,
    }))
    setUploads(newUploads)

    try {
      await withOfishSession(api, workspace ?? null, async (sessionId) => {
        for (let i = 0; i < files.length; i++) {
          const file = files[i]
          const destPath = path ? `${path}/${file.name}` : file.name
          const bytes = new Uint8Array(await file.arrayBuffer())
          setUploads((prev) => prev.map((u, j) => j === i ? { ...u, total: bytes.length } : u))
          try {
            const result = await uploadFile(api, sessionId, workspace ?? null, destPath, bytes, (uploaded, total) => {
              setUploads((prev) => prev.map((u, j) => j === i ? { ...u, uploaded, total } : u))
            })
            setUploads((prev) => prev.map((u, j) => j === i ? { ...u, status: "done" as const } : u))
            const node = nodes.find((n) => n.path === result.path)
            const absolute = node?.absolute ?? destPath
            attachFile({ path: result.path, name: file.name, absolute })
          } catch (err) {
            const msg = err instanceof Error ? err.message : String(err)
            setUploads((prev) => prev.map((u, j) => j === i ? { ...u, status: "error" as const, error: msg } : u))
          }
        }
      })
    } finally {
      setUploading(false)
      setTimeout(() => setUploads([]), 5000)
    }
  }

  const segments = path ? path.split("/").filter(Boolean) : []

  return (
    <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.6)", display: "flex", alignItems: "center", justifyContent: "center", padding: "var(--oc-space-4)", zIndex: 1001 }} onClick={onClose}>
      <div className="oc-panel" style={{ width: "100%", maxWidth: 480, maxHeight: "70vh", display: "flex", flexDirection: "column" }} onClick={(e) => e.stopPropagation()}>
        <div className="oc-row" style={{ justifyContent: "space-between", borderBottom: "1px solid var(--oc-border)", paddingBottom: "var(--oc-space-2)" }}>
          <strong>Attach files</strong>
          <div className="oc-row" style={{ gap: "var(--oc-space-2)" }}>
            <Button
              variant="primary"
              onClick={() => fileInputRef.current?.click()}
              disabled={uploading || !api}
            >
              {uploading ? "Uploading…" : "Upload"}
            </Button>
            <Button onClick={onClose}><IconClose width={14} height={14} /></Button>
          </div>
        </div>
        <input
          ref={fileInputRef}
          type="file"
          multiple
          style={{ display: "none" }}
          onChange={(e) => void onFilesPicked(e)}
        />

        {uploads.length > 0 ? (
          <div style={{ borderBottom: "1px solid var(--oc-border)", padding: "var(--oc-space-2) 0", maxHeight: 160, overflow: "auto" }}>
            {uploads.map((u, i) => (
              <div key={i} className="oc-row" style={{ padding: "var(--oc-space-1) var(--oc-space-2)", gap: "var(--oc-space-2)", fontSize: 11 }}>
                <span style={{ flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{u.name}</span>
                {u.status === "uploading" ? (
                  <span className="oc-muted">{u.total > 0 ? `${Math.round((u.uploaded / u.total) * 100)}%` : "…"}</span>
                ) : u.status === "done" ? (
                  <span style={{ color: "var(--oc-success, var(--oc-primary))" }}>✓</span>
                ) : (
                  <span style={{ color: "var(--oc-error)" }}>✗ {u.error ?? ""}</span>
                )}
              </div>
            ))}
          </div>
        ) : null}

        <div className="oc-row" style={{ gap: 4, padding: "var(--oc-space-2) 0", fontSize: 11, flexWrap: "wrap" }}>
          <button onClick={() => setPath("")} style={{ border: "none", background: "none", color: "var(--oc-primary)", cursor: "pointer", padding: 0, fontSize: 11 }}>root</button>
          {segments.map((seg, i) => (
            <span key={i} className="oc-row" style={{ gap: 4 }}>
              <IconClose width={8} height={8} style={{ transform: "rotate(-45deg)" }} />
              <button
                onClick={() => setPath(segments.slice(0, i + 1).join("/"))}
                style={{ border: "none", background: "none", color: "var(--oc-primary)", cursor: "pointer", padding: 0, fontSize: 11 }}
              >
                {seg}
              </button>
            </span>
          ))}
        </div>

        <div style={{ flex: 1, overflow: "auto", borderBottom: "1px solid var(--oc-border)" }}>
          {loading ? <div className="oc-muted" style={{ padding: "var(--oc-space-3)", fontSize: 11 }}>Loading…</div> : null}
          {nodes.map((node) => {
            const isDir = node.type === "directory"
            const isSel = selected.has(node.path)
            return (
              <div
                key={node.path}
                className="oc-row clickable"
                style={{ padding: "var(--oc-space-1) var(--oc-space-2)", gap: "var(--oc-space-2)", cursor: "pointer" }}
                onClick={() => isDir ? setPath(node.path) : toggle(node)}
              >
                <span style={{ color: isDir ? "var(--oc-primary)" : "var(--oc-text-muted)", fontWeight: isDir ? 600 : 400, width: 16, textAlign: "center" }}>
                  {isDir ? "▸" : isSel ? "✓" : ""}
                </span>
                <span style={{ flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                  {node.name}
                </span>
              </div>
            )
          })}
        </div>

        <div className="oc-row" style={{ justifyContent: "flex-end", gap: "var(--oc-space-2)", paddingTop: "var(--oc-space-2)" }}>
          <span className="oc-muted" style={{ fontSize: 11, marginRight: "auto" }}>{selected.size} selected</span>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" onClick={attach} disabled={selected.size === 0}>Attach</Button>
        </div>
      </div>
    </div>
  )
}
