export type Json = string | number | boolean | null | Json[] | { [key: string]: Json }
export interface JsonObject { [key: string]: Json }

export interface HealthResponse {
  healthy: boolean
  version?: string | null
}

export interface ProjectDto {
  id: string
  worktree: string
  vcsDir?: string | null
  vcs?: string | null
  time: { created: number; initialized?: number | null }
}

export interface VcsInfoDto {
  branch?: string | null
}

export interface PathInfoDto {
  state: string
  config: string
  worktree: string
  directory: string
}

export interface SessionDto {
  id: string
  projectID: string
  directory: string
  parentID?: string | null
  title: string
  version: string
  time: { created: number; updated?: number | null; compacting?: number | null }
  summary?: SessionSummaryDto | null
  share?: { url: string } | null
  revert?: SessionRevertDto | null
}

export interface SessionSummaryDto {
  additions: number
  deletions: number
  files: number
  diffs?: FileDiffDto[] | null
}

export interface FileDiffDto {
  file: string
  before: string
  after: string
  additions: number
  deletions: number
}

export interface SessionRevertDto {
  messageID: string
  partID?: string | null
  snapshot?: string | null
  diff?: string | null
}

export type SessionStatus =
  | { type: "idle" }
  | { type: "busy" }
  | { type: "retry"; attempt: number; message: string; next: number }

export interface SessionStatusDto {
  type: string
  attempt?: number | null
  message?: string | null
  next?: number | null
}

export interface CreateSessionRequest {
  parentID?: string | null
  title?: string | null
}

export interface ShellCommandRequest {
  agent: string
  model?: string | null
  command: string
}

export interface UpdateSessionRequest {
  title?: string | null
  archived?: boolean | null
}

export interface MessageWrapperDto {
  info: MessageInfoDto
  parts: PartDto[]
}

export interface MessageInfoDto {
  id: string
  sessionID: string
  time: { created: number; completed?: number | null }
  role: string
  parentID?: string | null
  model?: ModelRefDto | null
  modelID?: string | null
  providerID?: string | null
  agent?: string | null
  cost?: number | null
  tokens?: TokenUsageDto | null
  error?: MessageErrorDto | null
  path?: { cwd?: string | null; root?: string | null } | null
  summary?: Json | null
  finish?: string | null
  mode?: string | null
  system?: string | null
  tools?: JsonObject | null
}

export interface ModelRefDto {
  providerID: string
  modelID: string
}

export interface TokenUsageDto {
  input: number
  output: number
  reasoning: number
  cache?: { read: number; write: number } | null
}

export interface MessageErrorDto {
  name: string
  data?: JsonObject | null
}

export type PartType =
  | "text"
  | "reasoning"
  | "tool"
  | "file"
  | "patch"
  | "step-start"
  | "step-finish"
  | "snapshot"
  | "agent"
  | "retry"
  | "compaction"
  | "subtask"

export interface PartDto {
  id: string
  sessionID: string
  messageID: string
  type: PartType
  time?: { start?: number | null; end?: number | null; compacted?: number | null } | null
  text?: string | null
  synthetic?: boolean | null
  ignored?: boolean | null
  callID?: string | null
  tool?: string | null
  state?: ToolStateDto | null
  mime?: string | null
  filename?: string | null
  url?: string | null
  source?: JsonObject | null
  hash?: string | null
  files?: string[] | null
  snapshot?: string | null
  reason?: string | null
  cost?: number | null
  tokens?: TokenUsageDto | null
  name?: string | null
  attempt?: number | null
  error?: MessageErrorDto | null
  auto?: boolean | null
  prompt?: string | null
  description?: string | null
  agent?: string | null
  metadata?: JsonObject | null
}

export type ToolStatus = "pending" | "running" | "completed" | "error"

export interface ToolStateDto {
  status: ToolStatus
  input?: JsonObject | null
  raw?: string | null
  title?: string | null
  output?: string | null
  error?: string | null
  time?: { start?: number | null; end?: number | null; compacted?: number | null } | null
  metadata?: JsonObject | null
  attachments?: PartDto[] | null
}

export interface SendMessageRequest {
  messageID?: string | null
  model?: { providerID: string; modelID: string } | null
  agent?: string | null
  noReply?: boolean | null
  system?: string | null
  tools?: JsonObject | null
  variant?: string | null
  parts: PartInputDto[]
}

export interface PartInputDto {
  id?: string | null
  type: "text" | "file" | "agent" | "subtask"
  text?: string | null
  synthetic?: boolean | null
  ignored?: boolean | null
  time?: { start?: number | null; end?: number | null; compacted?: number | null } | null
  metadata?: JsonObject | null
  mime?: string | null
  filename?: string | null
  url?: string | null
  source?: JsonObject | null
  name?: string | null
  prompt?: string | null
  description?: string | null
  agent?: string | null
}

export interface TodoDto {
  id: string
  content: string
  status: "pending" | "in_progress" | "completed" | "cancelled"
  priority: "high" | "medium" | "low"
}

export interface FileNodeDto {
  name: string
  path: string
  absolute: string
  type: "file" | "directory"
  ignored?: boolean
}

export interface FileContentDto {
  type: string
  content: string
  diff?: string | null
  patch?: PatchDto | null
  encoding?: string | null
  mimeType?: string | null
  hash?: string | null
}

export interface PatchDto {
  oldFileName: string
  newFileName: string
  oldHeader?: string | null
  newHeader?: string | null
  hunks: HunkDto[]
  index?: string | null
}

export interface HunkDto {
  oldStart: number
  oldLines: number
  newStart: number
  newLines: number
  lines: string[]
}

export interface FileStatusDto {
  path: string
  status: "added" | "deleted" | "modified"
  added: number
  removed: number
}

export interface ProviderDto {
  id: string
  name: string
  source: "env" | "config" | "custom" | "api"
  env?: string[]
  key?: string | null
  options?: JsonObject | null
  models?: Record<string, ModelDto>
}

export interface ModelDto {
  id: string
  providerID: string
  name: string
  status?: string | null
  contextLength?: number | null
  inputCostPer1k?: number | null
  outputCostPer1k?: number | null
  supportsTools?: boolean | null
  supportsReasoning?: boolean | null
  options?: JsonObject | null
  variants?: JsonObject | null
  variant?: JsonObject | null
}

export interface ProvidersResponseDto {
  all: ProviderDto[]
  default?: Record<string, string>
  connected?: string[]
}

export interface AgentDto {
  name: string
  description?: string | null
  mode?: "subagent" | "primary" | "all" | null
  builtIn?: boolean
  native?: boolean
  hidden?: boolean | null
  color?: string | null
  model?: ModelRefDto | null
  prompt?: string | null
  tools?: Record<string, boolean> | null
  maxSteps?: number | null
}

export interface CommandDto {
  name: string
  description?: string | null
  agent?: string | null
  model?: string | null
  template?: Json | null
  subtask?: boolean | null
  mcp?: boolean | null
}

export interface PtyDto {
  id: string
  title: string
  command: string
  args: string[]
  cwd: string
  status: string
  pid?: number | null
}

export interface PermissionDto {
  id: string
  permission: string
  patterns: string[]
  sessionID: string
  metadata: JsonObject
  always: string[]
  tool?: { messageID: string; callID: string } | null
}

export interface QuestionRequestDto {
  id: string
  sessionID: string
  questions: QuestionDto[]
  tool?: { messageID: string; callID: string } | null
}

export interface QuestionDto {
  header: string
  question: string
  options: { label: string; description: string }[]
  multiple?: boolean
  custom?: boolean
}

export interface LspStatusDto {
  id: string
  name: string
  root: string
  status: "connected" | "error"
}

export interface FormatterStatusDto {
  name: string
  extensions: string[]
  enabled: boolean
}

export interface McpStatusDto {
  status: string
  error?: string | null
}

export interface ConfigDto {
  theme?: string | null
  logLevel?: string | null
  model?: string | null
  small_model?: string | null
  username?: string | null
  share?: string | null
  autoupdate?: Json | null
  disabled_providers?: string[] | null
  enabled_providers?: string[] | null
  agent?: Record<string, unknown> | null
  provider?: Record<string, unknown> | null
  mcp?: Record<string, unknown> | null
  tools?: Record<string, boolean> | null
  permission?: Json | null
  instructions?: string[] | null
}

export interface PermissionV2RequestDto {
  id: string
  sessionID: string
  action: string
  resources: string[]
  save?: string[]
  metadata?: JsonObject | null
  source?: { type: string; messageID: string; callID: string } | null
}

export interface SearchResultDto {
  path: string
  lines?: { text: string }[] | null
  line_number?: number | null
  absolute_offset?: number | null
  submatches?: { match: string; start: number; end: number }[] | null
}

export interface ProviderAuthMethodDto {
  type: "oauth" | "api"
  label: string
}

export interface ProviderAuthAuthorizationDto {
  url: string
  method: "auto" | "code"
  instructions: string
}

export interface AuthDto {
  type: "oauth" | "api" | "wellknown"
  refresh?: string | null
  access?: string | null
  expires?: number | null
  enterpriseUrl?: string | null
  key?: string | null
  token?: string | null
}

export interface ConfigProvidersDto {
  providers: import("./types").ProviderDto[]
  default?: Record<string, string>
}

export interface CreatePtyRequest {
  command?: string
  args?: string[]
  cwd?: string
  title?: string
  env?: Record<string, string>
}

export interface UpdatePtyRequest {
  title?: string
  size?: { rows: number; cols: number }
}
