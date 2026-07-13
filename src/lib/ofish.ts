import type { MessageWrapperDto, PartDto } from "./types"
import type { OpenCodeApi } from "./api"

const PAYLOAD_DELIMITER = "__OFISH_PAYLOAD__"
const CHUNK_BYTES = 256 * 1024
const UPLOAD_TOKEN_PREFIX = ".ofish.upload."

function shellSingleQuote(value: string): string {
  return "'" + value.replace(/'/g, "'\\''") + "'"
}

function shellWrap(script: string): string {
  const b64 = btoa(script.trimEnd() + "\n")
  return `printf %s ${shellSingleQuote(b64)} | (base64 -d 2>/dev/null || base64 -D) | sh`
}

function bytesToBase64(bytes: Uint8Array): string {
  const parts: string[] = []
  const stride = 65536
  for (let i = 0; i < bytes.length; i += stride) {
    const sub = bytes.subarray(i, Math.min(i + stride, bytes.length))
    parts.push(String.fromCharCode.apply(null, Array.from(sub) as number[]))
  }
  return btoa(parts.join(""))
}

interface OfishStatus {
  code: number
  status: string
  values: Record<string, string>
}

function extractOutput(message: MessageWrapperDto): string {
  let out = ""
  for (const part of message.parts ?? []) {
    const p = part as PartDto
    if (p.text && p.text.trim()) out += p.text + "\n"
    if (p.state?.output && p.state.output.trim()) out += p.state.output + "\n"
    if (p.state?.raw && p.state.raw.trim()) out += p.state.raw + "\n"
    if (p.state?.error && p.state.error.trim()) out += p.state.error + "\n"
  }
  return out
}

function parseStatus(output: string): OfishStatus | null {
  const lines = output.split("\n").map((l) => l.trim()).filter((l) => l.startsWith("### "))
  const last = lines[lines.length - 1]
  if (!last) return null
  const m = last.match(/^###\s+(\d{3})\s+(\S+)(?:\s+(.*))?$/)
  if (!m) return null
  const code = parseInt(m[1], 10)
  const status = m[2]
  const remainder = (m[3] ?? "").trim()
  const values: Record<string, string> = {}
  const re = /(\w+)=([^\s]+)/g
  let mm: RegExpExecArray | null
  while ((mm = re.exec(remainder)) !== null) {
    values[mm[1]] = mm[2].trim()
  }
  return { code, status, values }
}

interface Capabilities {
  base64DecodeFlag: string
  hashCommand: string | null
}

async function probeCapabilities(api: OpenCodeApi, sessionId: string, directory: string | null): Promise<Capabilities | null> {
  const cmd = shellWrap(`
    printf '#OFISH_HELLO\\n'
    missing=""
    have() { command -v "$1" >/dev/null 2>&1; }

    base64_decode=""
    if have base64; then
      encoded=$(printf test | base64 2>/dev/null)
      if printf '%s' "$encoded" | base64 -d >/dev/null 2>&1; then
        base64_decode="-d"
      elif printf '%s' "$encoded" | base64 -D >/dev/null 2>&1; then
        base64_decode="-D"
      else
        missing="$missing base64_decode"
      fi
    else
      missing="$missing base64"
    fi

    hash=""
    if have sha256sum; then
      hash="sha256sum"
    elif have shasum && printf test | shasum -a 256 >/dev/null 2>&1; then
      hash="shasum -a 256"
    elif have md5sum; then
      hash="md5sum"
    else
      missing="$missing hash"
    fi

    printf 'caps base64_decode=%s hash=%s\\n' "$base64_decode" "$hash"

    if [ -n "$missing" ]; then
      printf '### 501 caps_missing%s\\n' "$missing"
    else
      printf '### 200 ok\\n'
    fi
  `)

  const resp = await api.executeShellCommand(sessionId, { agent: "build", command: cmd }, directory)
  const output = extractOutput(resp)
  const status = parseStatus(output)
  if (!status || status.code !== 200) return null

  const capsLine = output.split("\n").find((l) => l.startsWith("caps "))
  if (!capsLine) return null
  const flag = capsLine.match(/base64_decode=(\S+)/)?.[1] ?? "-d"
  const hash = capsLine.match(/hash=(\S+)/)?.[1] || null
  if (!flag || flag === "-d" || flag === "-D") {
    return { base64DecodeFlag: flag, hashCommand: hash }
  }
  return null
}

function parentDirectory(path: string): string {
  const idx = path.lastIndexOf("/")
  if (idx < 0) return "."
  const parent = path.slice(0, idx)
  return parent || "."
}

function validateUploadToken(token: string, destPath: string): boolean {
  if (!token || token.startsWith("/")) return false
  const expectedParent = parentDirectory(destPath)
  const expectedSegments = expectedParent === "." ? [] : expectedParent.split("/")
  const tokenSegments = token.split("/")
  if (tokenSegments.length !== expectedSegments.length + 1) return false
  for (let i = 0; i < expectedSegments.length; i++) {
    if (tokenSegments[i] !== expectedSegments[i]) return false
  }
  const filename = tokenSegments[tokenSegments.length - 1]
  if (!filename.startsWith(UPLOAD_TOKEN_PREFIX)) return false
  const suffix = filename.slice(UPLOAD_TOKEN_PREFIX.length)
  if (!suffix) return false
  return true
}

async function abortUpload(api: OpenCodeApi, sessionId: string, directory: string | null, token: string): Promise<void> {
  try {
    const cmd = shellWrap(`rm -f -- ${shellSingleQuote(token)} >/dev/null 2>&1; printf '### 204 deleted\\n'`)
    await api.executeShellCommand(sessionId, { agent: "build", command: cmd }, directory)
  } catch {
    /* best effort */
  }
}

export interface UploadResult {
  path: string
  hash?: string
}

export async function uploadFile(
  api: OpenCodeApi,
  sessionId: string,
  directory: string | null,
  destPath: string,
  bytes: Uint8Array,
  onProgress?: (uploaded: number, total: number) => void,
): Promise<UploadResult> {
  const caps = await probeCapabilities(api, sessionId, directory)
  if (!caps) throw new Error("OFISH capabilities unavailable (base64/hash not found)")

  const parent = parentDirectory(destPath)
  const initCmd = shellWrap(`
    printf '#OFISH_UPLOAD_INIT\\n'
    P=${shellSingleQuote(destPath)}
    D=${shellSingleQuote(parent)}
    mkdir -p -- "$D" || { printf '### 500 failed reason=mkdir\\n'; exit 0; }
    TMP=$(mktemp "$D/.ofish.upload.XXXXXX") || { printf '### 500 failed reason=mktemp\\n'; exit 0; }
    printf '### 200 ok upload=%s\\n' "$TMP"
    exit 0
  `)

  const initResp = await api.executeShellCommand(sessionId, { agent: "build", command: initCmd }, directory)
  const initStatus = parseStatus(extractOutput(initResp))
  if (!initStatus || initStatus.code !== 200 || !initStatus.values.upload) {
    throw new Error(`OFISH upload init failed: ${initStatus?.status ?? "malformed"}`)
  }

  const token = initStatus.values.upload
  if (!validateUploadToken(token, destPath)) {
    await abortUpload(api, sessionId, directory, token)
    throw new Error("Unsafe OFISH upload token")
  }

  const total = bytes.length
  let uploaded = 0

  try {
    for (let offset = 0; offset < total; offset += CHUNK_BYTES) {
      const end = Math.min(offset + CHUNK_BYTES, total)
      const chunk = bytes.subarray(offset, end)
      const b64 = bytesToBase64(chunk)
      const chunkCmd = shellWrap(`
        printf '#OFISH_UPLOAD_CHUNK\\n'
        TMP=${shellSingleQuote(token)}
        if [ ! -f "$TMP" ]; then printf '### 412 precondition reason=missing_tmp\\n'; exit 0; fi
        base64 ${caps.base64DecodeFlag} >> "$TMP" <<'${PAYLOAD_DELIMITER}'
${b64}
${PAYLOAD_DELIMITER}
        if [ $? -ne 0 ]; then printf '### 500 failed reason=decode\\n'; exit 0; fi
        printf '### 200 ok\\n'
        exit 0
      `)

      const chunkResp = await api.executeShellCommand(sessionId, { agent: "build", command: chunkCmd }, directory)
      const chunkStatus = parseStatus(extractOutput(chunkResp))
      if (!chunkStatus || chunkStatus.code !== 200) {
        throw new Error(`OFISH chunk failed at ${offset}: ${chunkStatus?.status ?? "malformed"}`)
      }
      uploaded = end
      onProgress?.(uploaded, total)
    }

    const hashFn = caps.hashCommand
      ? `HASH=$(${caps.hashCommand} "$P" 2>/dev/null | awk '{print $1}')`
      : 'HASH=""'
    const finishCmd = shellWrap(`
      printf '#OFISH_UPLOAD_FINISH\\n'
      P=${shellSingleQuote(destPath)}
      D=${shellSingleQuote(parent)}
      TMP=${shellSingleQuote(token)}
      if [ ! -f "$TMP" ]; then printf '### 412 precondition reason=missing_tmp\\n'; exit 0; fi
      mv -f -- "$TMP" "$P" || { printf '### 500 failed reason=mv\\n'; exit 0; }
      ${hashFn}
      printf '### 200 ok hash=%s\\n' "$HASH"
      exit 0
    `)

    const finishResp = await api.executeShellCommand(sessionId, { agent: "build", command: finishCmd }, directory)
    const finishStatus = parseStatus(extractOutput(finishResp))
    if (!finishStatus || finishStatus.code !== 200) {
      throw new Error(`OFISH finish failed: ${finishStatus?.status ?? "malformed"}`)
    }

    return { path: destPath, hash: finishStatus.values.hash || undefined }
  } catch (err) {
    await abortUpload(api, sessionId, directory, token)
    throw err
  }
}

export async function withOfishSession<T>(
  api: OpenCodeApi,
  directory: string | null,
  block: (sessionId: string) => Promise<T>,
): Promise<T> {
  const session = await api.createSession(directory, { title: "[ofish] upload" })
  try {
    return await block(session.id)
  } finally {
    try { await api.deleteSession(session.id, directory) } catch { /* best effort */ }
  }
}
