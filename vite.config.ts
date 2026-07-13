import { defineConfig } from "vite"
import react from "@vitejs/plugin-react"
import { VitePWA } from "vite-plugin-pwa"
import path from "node:path"
import fs from "node:fs"
import { Readable } from "node:stream"
import net from "node:net"
import tls from "node:tls"
import { URL } from "node:url"
import type { ViteDevServer } from "vite"

const PROXY_PREFIX = "/__oc/"

function loadAllowedHosts(): string[] {
  const file = path.resolve(__dirname, "allowed-hosts.txt")
  try {
    const content = fs.readFileSync(file, "utf8")
    return content
      .split("\n")
      .map((l) => l.trim())
      .filter((l) => l && !l.startsWith("#"))
  } catch {
    return []
  }
}

function corsHeaders(): Record<string, string> {
  return {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET,POST,PUT,PATCH,DELETE,OPTIONS",
    "Access-Control-Allow-Headers": "Authorization, Content-Type, Accept, x-oc-target",
    "Access-Control-Max-Age": "86400",
  }
}

function installProxy(server: ViteDevServer) {
  console.log("[oc] dev proxy installed on /__oc")
  server.middlewares.use(async (req, res, next) => {
    const url = req.url ?? ""
    if (!url.startsWith(PROXY_PREFIX)) return next()
    if (req.method === "OPTIONS") {
      for (const [k, v] of Object.entries(corsHeaders())) res.setHeader(k, v)
      res.statusCode = 204
      res.end()
      return
    }

    const targetHeader = req.headers["x-oc-target"] as string | string[] | undefined
    const rawTarget = Array.isArray(targetHeader) ? targetHeader[0] : targetHeader
    if (!rawTarget) {
      res.statusCode = 400
      res.end("missing x-oc-target")
      return
    }
    let base: string
    try {
      base = decodeURIComponent(rawTarget)
    } catch {
      base = rawTarget
    }
    base = base.replace(/\/+$/, "")
    const rest = url.slice(PROXY_PREFIX.length)
    const targetUrl = `${base}/${rest}`

    const chunks: Buffer[] = []
    for await (const c of req) chunks.push(typeof c === "string" ? Buffer.from(c) : c)
    const body = chunks.length ? Buffer.concat(chunks) : undefined

    const fwdHeaders: Record<string, string> = {}
    for (const h of ["authorization", "content-type", "accept"]) {
      const v = req.headers[h]
      if (v) fwdHeaders[h] = Array.isArray(v) ? v.join(",") : v
    }

    const abort = new AbortController()
    const onClientClose = () => { try { abort.abort() } catch { /* ignore */ } }
    req.on("close", onClientClose)
    res.on("close", onClientClose)

    let upstream: Response
    try {
      upstream = await fetch(targetUrl, { method: req.method, headers: fwdHeaders, body, signal: abort.signal })
    } catch (e) {
      if (abort.signal.aborted) return
      res.statusCode = 502
      for (const [k, v] of Object.entries(corsHeaders())) res.setHeader(k, v)
      res.end(`proxy fetch failed: ${e instanceof Error ? e.message : String(e)}`)
      return
    }

    res.statusCode = upstream.status
    upstream.headers.forEach((v, k) => {
      const lk = k.toLowerCase()
      if (lk === "transfer-encoding" || lk === "content-length" || lk === "connection" || lk === "content-encoding") return
      res.setHeader(k, v)
    })
    for (const [k, v] of Object.entries(corsHeaders())) res.setHeader(k, v)

    if (upstream.body) {
      const stream = Readable.fromWeb(upstream.body as unknown as import("node:stream").ReadableStream)
      const onErr = (e: Error) => {
        if (!res.writableEnded) try { res.end() } catch { /* ignore */ }
        try { stream.destroy() } catch { /* ignore */ }
        if (!String(e?.message || "").includes("terminated") && !String(e?.message || "").includes("aborted")) {
          log(`proxy stream error: ${e?.message || e}`)
        }
      }
      stream.on("error", onErr)
      res.on("error", onErr)
      res.on("close", () => { try { stream.destroy() } catch { /* ignore */ } try { upstream.body?.cancel().catch(() => {}) } catch { /* ignore */ } })
      stream.pipe(res)
    } else {
      res.end()
    }
  })
}

function installWsProxy(server: ViteDevServer) {
  const httpServer = server.httpServer
  if (!httpServer) return
  console.log("[oc-ws] WebSocket upgrade proxy installed on /__oc/pty/*/connect")
  httpServer.on("upgrade", (req: import("http").IncomingMessage, socket: import("net").Socket, head: Buffer) => {
    const rawUrl = req.url ?? ""
    const pathOnly = rawUrl.split("?")[0]
    if (!pathOnly.startsWith(`${PROXY_PREFIX}pty/`) || !pathOnly.endsWith("/connect")) return
    console.log(`[oc-ws] upgrade request received: ${pathOnly}`)
    const qidx = rawUrl.indexOf("?")
    const search = qidx >= 0 ? new URLSearchParams(rawUrl.slice(qidx + 1)) : new URLSearchParams()
    const targetEnc = search.get("target")
    const authEnc = search.get("auth")
    if (!targetEnc || !authEnc) {
      socket.destroy()
      return
    }
    let target: URL
    try {
      target = new URL(decodeURIComponent(targetEnc))
    } catch {
      socket.destroy()
      return
    }
    const upstreamPath = pathOnly.slice(PROXY_PREFIX.length - 1)
    const useTls = target.protocol === "https:" || target.protocol === "wss:"
    const port = target.port ? Number(target.port) : useTls ? 443 : 80
    const host = target.hostname
    const log = (msg: string) => console.log(`[oc-ws] ${host}:${port} ${upstreamPath} ${msg}`)

    const upstream = useTls ? tls.connect({ host, port, servername: host }) : net.connect({ host, port })
    let settled = false
    const timer = setTimeout(() => {
      if (settled) return
      log("timeout (upstream did not complete the WS handshake in 20s)")
      socket.destroy()
      upstream.destroy()
    }, 20000)

    const cleanup = () => {
      clearTimeout(timer)
      upstream.destroy()
      socket.destroy()
    }
    upstream.on("error", (e) => { log(`upstream error: ${e.message}`); cleanup() })
    socket.on("error", cleanup)

    upstream.on("secureConnect", () => void handle())
    upstream.on("connect", () => void handle())

    function handle() {
      log(`upstream connected, sending WS upgrade`)
      const key = req.headers["sec-websocket-key"]
      const version = req.headers["sec-websocket-version"] || "13"
      const ext = req.headers["sec-websocket-extensions"]
      const proto = req.headers["sec-websocket-protocol"]
      const origin = req.headers["origin"]
      const lines = [
        `GET ${upstreamPath} HTTP/1.1`,
        `Host: ${host}:${port}`,
        `Upgrade: websocket`,
        `Connection: Upgrade`,
        `Sec-WebSocket-Key: ${key}`,
        `Sec-WebSocket-Version: ${version}`,
      ]
      if (origin) lines.push(`Origin: ${Array.isArray(origin) ? origin[0] : origin}`)
      if (ext) lines.push(`Sec-WebSocket-Extensions: ${Array.isArray(ext) ? ext.join(", ") : ext}`)
      if (proto) lines.push(`Sec-WebSocket-Protocol: ${Array.isArray(proto) ? proto.join(", ") : proto}`)
      lines.push(`Authorization: ${decodeURIComponent(authEnc)}`)
      lines.push("", "")
      upstream.write(lines.join("\r\n"))
      if (head && head.length) upstream.write(head)

      upstream.once("data", (first: Buffer) => {
        settled = true
        clearTimeout(timer)
        const statusLine = first.toString("latin1").split("\r\n")[0]
        log(`upstream response: ${statusLine}`)
        socket.write(first)
        upstream.pipe(socket)
      })
      socket.pipe(upstream)
      upstream.on("close", () => socket.destroy())
      socket.on("close", () => upstream.destroy())
    }
  })
}

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: "autoUpdate",
      includeAssets: ["favicon.svg", "icons/icon-192.png", "icons/icon-512.png"],
      manifest: {
        name: "P4OC Web — Pocket for OpenCode",
        short_name: "P4OC",
        description: "A web/PWA client for OpenCode server — chat, sessions, terminal, and files from any browser.",
        theme_color: "#1e1e2e",
        background_color: "#1e1e2e",
        display: "standalone",
        orientation: "any",
        scope: "/",
        start_url: "/",
        categories: ["productivity", "developer"],
        icons: [
          { src: "icons/icon-192.png", sizes: "192x192", type: "image/png" },
          { src: "icons/icon-512.png", sizes: "512x512", type: "image/png" },
          { src: "icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" }
        ]
      },
      devOptions: {
        enabled: true,
        type: "module",
      },
      workbox: {
        globPatterns: ["**/*.{html,svg,png,ico,woff2,json}"],
        navigateFallback: "index.html",
        runtimeCaching: [
          {
            urlPattern: /\.(js|css|woff2)$/,
            handler: "CacheFirst",
            options: { cacheName: "p4oc-assets" },
          },
        ],
      }
    }),
    {
      name: "opencode-dev-proxy",
      configureServer(server) {
        installProxy(server)
        installWsProxy(server)
      },
      configurePreviewServer(server) {
        installProxy(server)
        installWsProxy(server)
      },
    },
  ],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "src")
    }
  },
  server: {
    port: 5173,
    host: true,
    allowedHosts: loadAllowedHosts()
  }
})
