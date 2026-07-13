import type {
  AgentDto,
  CommandDto,
  ConfigDto,
  CreateSessionRequest,
  FileContentDto,
  FileNodeDto,
  FileStatusDto,
  FormatterStatusDto,
  HealthResponse,
  LspStatusDto,
  MessageWrapperDto,
  PathInfoDto,
  PermissionV2RequestDto,
  ProjectDto,
  ProvidersResponseDto,
  PtyDto,
  QuestionRequestDto,
  SearchResultDto,
  SendMessageRequest,
  SessionDto,
  SessionStatusDto,
  ShellCommandRequest,
  UpdateSessionRequest,
  VcsInfoDto,
} from "./types"
import { PROXY_PREFIX, proxyHeaders, shouldProxy } from "./proxy"

export interface ConnectionConfig {
  url: string
  password: string
}

export class ApiError extends Error {
  status: number
  body: string
  constructor(message: string, status: number, body: string) {
    super(message)
    this.name = "ApiError"
    this.status = status
    this.body = body
  }
}

function authHeader(password: string): string {
  return `Basic ${btoa(`opencode:${password}`)}`
}

function normalizeUrl(url: string): string {
  return url.replace(/\/+$/, "")
}

function qs(params: Record<string, string | number | boolean | null | undefined>): string {
  const sp = new URLSearchParams()
  for (const [k, v] of Object.entries(params)) {
    if (v === null || v === undefined) continue
    sp.set(k, String(v))
  }
  const s = sp.toString()
  return s ? `?${s}` : ""
}

export class OpenCodeApi {
  readonly baseUrl: string
  private readonly password: string
  private readonly target: string
  private readonly useProxy: boolean

  constructor(config: ConnectionConfig) {
    this.target = normalizeUrl(config.url)
    this.password = config.password
    this.useProxy = shouldProxy(this.target)
    this.baseUrl = this.useProxy ? PROXY_PREFIX : this.target
  }

  private headers(json = true): Record<string, string> {
    const h: Record<string, string> = { Authorization: authHeader(this.password) }
    if (json) h["Content-Type"] = "application/json"
    h["Accept"] = "application/json"
    if (this.useProxy) Object.assign(h, proxyHeaders(this.target))
    return h
  }

  private async req<T>(
    path: string,
    init: RequestInit & { query?: Record<string, string | number | boolean | null | undefined> } = {},
  ): Promise<T> {
    const { query, ...rest } = init
    const url = `${this.baseUrl}/${path.replace(/^\//, "")}${query ? qs(query) : ""}`
    const res = await fetch(url, { ...rest, headers: { ...this.headers(rest.method === "POST" || rest.method === "PATCH" || rest.method === "PUT" ? true : false), ...(rest.headers as Record<string, string> | undefined) } })
    const text = await res.text()
    if (!res.ok) {
      let message = `HTTP ${res.status}`
      try {
        const j = text ? (JSON.parse(text) as { error?: string; message?: string }) : null
        message = j?.error ?? j?.message ?? message
      } catch {
        /* keep message */
      }
      throw new ApiError(message, res.status, text)
    }
    if (res.status === 204 || !text) return undefined as unknown as T
    const ct = res.headers.get("content-type") ?? ""
    return (ct.includes("application/json") ? JSON.parse(text) : text) as T
  }

  health(): Promise<HealthResponse> {
    return this.req<HealthResponse>("global/health")
  }

  listProjects(): Promise<ProjectDto[]> {
    return this.req<ProjectDto[]>("project")
  }
  getCurrentProject(): Promise<ProjectDto> {
    return this.req<ProjectDto>("project/current")
  }
  getPath(): Promise<PathInfoDto> {
    return this.req<PathInfoDto>("path")
  }
  getVcsInfo(directory: string | null): Promise<VcsInfoDto> {
    return this.req<VcsInfoDto>("vcs", { query: { directory } })
  }

  listSessions(directory: string | null, opts: { roots?: boolean; scope?: string; start?: number; search?: string; limit?: number } = {}): Promise<SessionDto[]> {
    return this.req<SessionDto[]>("session", { query: { directory, roots: opts.roots, scope: opts.scope, start: opts.start, search: opts.search, limit: opts.limit } })
  }
  createSession(directory: string | null, body: CreateSessionRequest): Promise<SessionDto> {
    return this.req<SessionDto>("session", { method: "POST", body: JSON.stringify(body), query: { directory } })
  }
  getSession(id: string, directory: string | null): Promise<SessionDto> {
    return this.req<SessionDto>(`session/${encodeURIComponent(id)}`, { query: { directory } })
  }
  deleteSession(id: string, directory: string | null): Promise<boolean> {
    return this.req<boolean>(`session/${encodeURIComponent(id)}`, { method: "DELETE", query: { directory } })
  }
  updateSession(id: string, body: UpdateSessionRequest, directory: string | null): Promise<SessionDto> {
    return this.req<SessionDto>(`session/${encodeURIComponent(id)}`, { method: "PATCH", body: JSON.stringify(body), query: { directory } })
  }
  getSessionStatuses(directory: string | null): Promise<Record<string, SessionStatusDto>> {
    return this.req<Record<string, SessionStatusDto>>("session/status", { query: { directory } })
  }
  abortSession(id: string, directory: string | null): Promise<void> {
    return this.req<void>(`session/${encodeURIComponent(id)}/abort`, { method: "POST", query: { directory } })
  }
  getSessionDiff(id: string, directory: string | null, messageID?: string): Promise<import("./types").FileDiffDto[]> {
    return this.req<import("./types").FileDiffDto[]>(`session/${encodeURIComponent(id)}/diff`, { query: { directory, messageID } })
  }
  forkSession(id: string, body: { messageID?: string | null }, directory: string | null): Promise<SessionDto> {
    return this.req<SessionDto>(`session/${encodeURIComponent(id)}/fork`, { method: "POST", body: JSON.stringify(body), query: { directory } })
  }
  shareSession(id: string, directory: string | null): Promise<SessionDto> {
    return this.req<SessionDto>(`session/${encodeURIComponent(id)}/share`, { method: "POST", query: { directory } })
  }
  unshareSession(id: string, directory: string | null): Promise<SessionDto> {
    return this.req<SessionDto>(`session/${encodeURIComponent(id)}/share`, { method: "DELETE", query: { directory } })
  }
  summarizeSession(id: string, directory: string | null): Promise<boolean> {
    return this.req<boolean>(`session/${encodeURIComponent(id)}/summarize`, { method: "POST", query: { directory } })
  }
  revertSession(id: string, body: { messageID: string; partID?: string | null }, directory: string | null): Promise<SessionDto> {
    return this.req<SessionDto>(`session/${encodeURIComponent(id)}/revert`, { method: "POST", body: JSON.stringify(body), query: { directory } })
  }
  unrevertSession(id: string, directory: string | null): Promise<SessionDto> {
    return this.req<SessionDto>(`session/${encodeURIComponent(id)}/unrevert`, { method: "POST", query: { directory } })
  }
  getSessionChildren(id: string, directory: string | null): Promise<SessionDto[]> {
    return this.req<SessionDto[]>(`session/${encodeURIComponent(id)}/children`, { query: { directory } })
  }
  getSessionTodos(id: string, directory: string | null): Promise<import("./types").TodoDto[]> {
    return this.req<import("./types").TodoDto[]>(`session/${encodeURIComponent(id)}/todo`, { query: { directory } })
  }

  private normalizeMessages(raw: unknown): { messages: MessageWrapperDto[]; cursor?: { previous?: string; next?: string } } {
    if (raw == null) return { messages: [], cursor: undefined }
    if (Array.isArray(raw)) return { messages: raw as MessageWrapperDto[], cursor: undefined }
    const env = raw as { data?: MessageWrapperDto[]; cursor?: { previous?: string; next?: string } }
    return { messages: env.data ?? [], cursor: env.cursor }
  }

  getMessages(sessionId: string, directory: string | null, opts: { limit?: number; cursor?: string } = {}): Promise<{ messages: MessageWrapperDto[]; cursor?: { previous?: string; next?: string } }> {
    const enc = encodeURIComponent(sessionId)
    return this.req<unknown>(`session/${enc}/message`, { query: { directory, limit: opts.limit } }).then((r) => this.normalizeMessages(r))
  }
  sendMessageAsync(sessionId: string, body: SendMessageRequest, directory: string | null): Promise<void> {
    return this.req<void>(`session/${encodeURIComponent(sessionId)}/prompt_async`, {
      method: "POST",
      body: JSON.stringify(body),
      query: { directory },
    })
  }

  executeShellCommand(sessionId: string, body: ShellCommandRequest, directory: string | null): Promise<MessageWrapperDto> {
    return this.req<MessageWrapperDto>(`session/${encodeURIComponent(sessionId)}/shell`, {
      method: "POST",
      body: JSON.stringify(body),
      query: { directory },
    })
  }

  listFiles(path: string, directory: string | null): Promise<FileNodeDto[]> {
    return this.req<FileNodeDto[]>("file", { query: { path, directory } })
  }
  readFile(path: string, directory: string | null): Promise<FileContentDto> {
    return this.req<FileContentDto>("file/content", { query: { path, directory } })
  }
  getFileStatus(directory: string | null): Promise<FileStatusDto[]> {
    return this.req<FileStatusDto[]>("file/status", { query: { directory } })
  }
  searchFiles(query: string, limit?: number): Promise<string[]> {
    return this.req<string[]>("find/file", { query: { query, limit } })
  }
  searchSymbols(query: string, directory: string | null): Promise<SearchResultDto[]> {
    return this.req<SearchResultDto[]>("find/symbol", { query: { query, directory } })
  }

  getConfig(): Promise<ConfigDto> {
    return this.req<ConfigDto>("config")
  }
  updateConfig(body: ConfigDto): Promise<ConfigDto> {
    return this.req<ConfigDto>("config", { method: "PATCH", body: JSON.stringify(body) })
  }
  getProviders(): Promise<ProvidersResponseDto> {
    return this.req<ProvidersResponseDto>("provider")
  }
  getProviderAuthMethods(): Promise<Record<string, import("./types").ProviderAuthMethodDto[]>> {
    return this.req<Record<string, import("./types").ProviderAuthMethodDto[]>>("provider/auth")
  }
  authorizeProvider(id: string): Promise<import("./types").ProviderAuthAuthorizationDto> {
    return this.req<import("./types").ProviderAuthAuthorizationDto>(`provider/${encodeURIComponent(id)}/oauth/authorize`, { method: "POST" })
  }
  oauthCallback(id: string, body: { code?: string | null; state?: string | null }): Promise<boolean> {
    return this.req<boolean>(`provider/${encodeURIComponent(id)}/oauth/callback`, { method: "POST", body: JSON.stringify(body) })
  }
  setAuth(id: string, auth: import("./types").AuthDto): Promise<boolean> {
    return this.req<boolean>(`auth/${encodeURIComponent(id)}`, { method: "PUT", body: JSON.stringify(auth) })
  }
  getConfigProviders(): Promise<import("./types").ConfigProvidersDto> {
    return this.req<import("./types").ConfigProvidersDto>("config/providers")
  }
  getAgents(): Promise<AgentDto[]> {
    return this.req<AgentDto[]>("agent")
  }
  listCommands(directory: string | null): Promise<CommandDto[]> {
    return this.req<CommandDto[]>("command", { query: { directory } })
  }

  listPermissions(directory: string | null) {
    return this.req<import("./types").PermissionDto[]>("permission", { query: { directory } })
  }
  listSessionPermissionsV2(sessionId: string): Promise<{ data: PermissionV2RequestDto[] }> {
    return this.req<{ data: PermissionV2RequestDto[] }>(`api/session/${encodeURIComponent(sessionId)}/permission`)
  }
  respondToPermissionV2(sessionId: string, requestId: string, reply: string, message?: string): Promise<void> {
    return this.req<void>(`api/session/${encodeURIComponent(sessionId)}/permission/${encodeURIComponent(requestId)}/reply`, {
      method: "POST",
      body: JSON.stringify({ reply, message }),
    })
  }

  getLspStatus(): Promise<LspStatusDto[]> {
    return this.req<LspStatusDto[]>("lsp")
  }
  getFormatterStatus(): Promise<FormatterStatusDto[]> {
    return this.req<FormatterStatusDto[]>("formatter")
  }
  getMcpStatus(): Promise<Record<string, import("./types").McpStatusDto>> {
    return this.req<Record<string, import("./types").McpStatusDto>>("mcp")
  }

  listPtySessions(): Promise<PtyDto[]> {
    return this.req<PtyDto[]>("pty")
  }
  createPtySession(body: import("./types").CreatePtyRequest): Promise<PtyDto> {
    return this.req<PtyDto>("pty", { method: "POST", body: JSON.stringify(body) })
  }
  getPtySession(id: string): Promise<PtyDto> {
    return this.req<PtyDto>(`pty/${encodeURIComponent(id)}`)
  }
  updatePtySession(id: string, body: import("./types").UpdatePtyRequest): Promise<PtyDto> {
    return this.req<PtyDto>(`pty/${encodeURIComponent(id)}`, { method: "PATCH", body: JSON.stringify(body) })
  }
  deletePtySession(id: string): Promise<boolean> {
    return this.req<boolean>(`pty/${encodeURIComponent(id)}`, { method: "DELETE" })
  }

  listPendingQuestions(directory: string | null): Promise<QuestionRequestDto[]> {
    return this.req<QuestionRequestDto[]>("question", { query: { directory } })
  }
  replyQuestion(requestId: string, answers: string[][], directory: string | null): Promise<boolean> {
    return this.req<boolean>(`question/${encodeURIComponent(requestId)}/reply`, { method: "POST", body: JSON.stringify({ answers }), query: { directory } })
  }
  rejectQuestion(requestId: string, directory: string | null): Promise<boolean> {
    return this.req<boolean>(`question/${encodeURIComponent(requestId)}/reject`, { method: "POST", query: { directory } })
  }
}
