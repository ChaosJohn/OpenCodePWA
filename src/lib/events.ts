import type {
  FileDiffDto,
  JsonObject,
  MessageErrorDto,
  PartDto,
  PermissionV2RequestDto,
  QuestionDto,
  SessionDto,
  SessionStatusDto,
  TodoDto,
} from "./types"

export type OpenCodeEvent =
  | { type: "message.updated"; directory: string | null; message: unknown }
  | { type: "message.part.updated"; directory: string | null; part: PartDto; delta: string | null }
  | {
      type: "message.part.delta"
      directory: string | null
      sessionID: string | null
      messageID: string
      partID: string
      field: string
      delta: string
    }
  | { type: "message.removed"; directory: string | null; sessionID: string; messageID: string }
  | {
      type: "message.part.removed"
      directory: string | null
      sessionID: string
      messageID: string
      partID: string
    }
  | { type: "session.created"; directory: string | null; session: SessionDto }
  | { type: "session.updated"; directory: string | null; session: SessionDto }
  | { type: "session.deleted"; directory: string | null; session: SessionDto }
  | { type: "session.status"; directory: string | null; sessionID: string; status: SessionStatusDto }
  | { type: "session.diff"; directory: string | null; sessionID: string; diffs: FileDiffDto[] }
  | { type: "session.error"; directory: string | null; sessionID: string | null; error: MessageErrorDto | null }
  | { type: "session.compacted"; directory: string | null; sessionID: string }
  | { type: "session.idle"; directory: string | null; sessionID: string }
  | { type: "permission.asked"; directory: string | null; permission: unknown }
  | { type: "permission.v2.asked"; directory: string | null; permission: PermissionV2RequestDto }
  | { type: "permission.replied"; directory: string | null; sessionID: string; requestID: string; reply: string }
  | { type: "question.asked"; directory: string | null; request: QuestionRequestPayload }
  | { type: "question.replied"; directory: string | null; sessionID: string; requestID: string; answers: string[][] }
  | { type: "question.rejected"; directory: string | null; sessionID: string; requestID: string }
  | { type: "todo.updated"; directory: string | null; sessionID: string; todos: TodoDto[] }
  | { type: "command.executed"; directory: string | null; name: string; sessionID: string; arguments: string; messageID: string }
  | { type: "file.edited"; directory: string | null; file: string }
  | { type: "file.watcher.updated"; directory: string | null; file: string; event: string }
  | { type: "vcs.branch.updated"; directory: string | null; branch: string | null }
  | { type: "server.connected"; directory: string | null }
  | { type: "pty.created"; directory: string | null; pty: unknown }
  | { type: "pty.updated"; directory: string | null; pty: unknown }
  | { type: "pty.exited"; directory: string | null; id: string; exitCode: number }
  | { type: "pty.deleted"; directory: string | null; id: string }
  | { type: "server.instance.disposed"; directory: string | null; disposedDirectory: string }

export interface QuestionRequestPayload {
  id: string
  sessionID: string
  questions: QuestionDto[]
  tool?: { messageID: string; callID: string } | null
}

interface EventData {
  type: string
  properties: JsonObject
}

interface GlobalEvent {
  directory?: string | null
  payload: EventData
}

function asString(v: unknown): string | null {
  return typeof v === "string" ? v : null
}

function asNumber(v: unknown): number {
  return typeof v === "number" && Number.isFinite(v) ? v : 0
}

export function parseEvent(raw: string): OpenCodeEvent | null {
  let data: unknown
  try {
    data = JSON.parse(raw)
  } catch {
    return null
  }
  if (!data || typeof data !== "object") return null

  let directory: string | null = null
  let payload: EventData | null = null
  const asGlobal = data as Partial<GlobalEvent>
  if (asGlobal.payload && typeof asGlobal.payload === "object" && "type" in asGlobal.payload) {
    directory = asString(asGlobal.directory)
    payload = asGlobal.payload as EventData
  } else if ("type" in (data as Record<string, unknown>)) {
    payload = data as EventData
  }
  if (!payload || !payload.type) return null
  const props = (payload.properties ?? {}) as JsonObject
  const dir = directory

  switch (payload.type) {
    case "message.updated":
      return { type: "message.updated", directory: dir, message: props.info }
    case "message.part.updated":
      return { type: "message.part.updated", directory: dir, part: (props.part as unknown as PartDto) ?? null, delta: asString(props.delta) }
    case "message.part.delta":
      return {
        type: "message.part.delta",
        directory: dir,
        sessionID: asString(props.sessionID),
        messageID: asString(props.messageID) ?? "",
        partID: asString(props.partID) ?? "",
        field: asString(props.field) ?? "",
        delta: asString(props.delta) ?? "",
      }
    case "message.removed":
      return {
        type: "message.removed",
        directory: dir,
        sessionID: asString(props.sessionID) ?? "",
        messageID: asString(props.messageID) ?? "",
      }
    case "message.part.removed":
      return {
        type: "message.part.removed",
        directory: dir,
        sessionID: asString(props.sessionID) ?? "",
        messageID: asString(props.messageID) ?? "",
        partID: asString(props.partID) ?? "",
      }
    case "session.created":
      return { type: "session.created", directory: dir, session: (props.info as unknown as SessionDto) ?? (props as unknown as SessionDto) }
    case "session.updated":
      return { type: "session.updated", directory: dir, session: (props.info as unknown as SessionDto) ?? (props as unknown as SessionDto) }
    case "session.deleted":
      return { type: "session.deleted", directory: dir, session: (props.info as unknown as SessionDto) ?? (props as unknown as SessionDto) }
    case "session.status":
      return {
        type: "session.status",
        directory: dir,
        sessionID: asString(props.sessionID) ?? "",
        status: (props.status as unknown as SessionStatusDto) ?? { type: "idle" },
      }
    case "session.diff":
      return {
        type: "session.diff",
        directory: dir,
        sessionID: asString(props.sessionID) ?? "",
        diffs: (props.diff as unknown as FileDiffDto[]) ?? [],
      }
    case "session.error":
      return { type: "session.error", directory: dir, sessionID: asString(props.sessionID), error: (props.error as unknown as MessageErrorDto) ?? null }
    case "session.compacted":
      return { type: "session.compacted", directory: dir, sessionID: asString(props.sessionID) ?? "" }
    case "session.idle":
      return { type: "session.idle", directory: dir, sessionID: asString(props.sessionID) ?? "" }
    case "permission.asked":
      return { type: "permission.asked", directory: dir, permission: props }
    case "permission.v2.asked":
      return { type: "permission.v2.asked", directory: dir, permission: props as unknown as PermissionV2RequestDto }
    case "permission.replied":
    case "permission.v2.replied":
      return {
        type: "permission.replied",
        directory: dir,
        sessionID: asString(props.sessionID) ?? "",
        requestID: asString(props.requestID) ?? "",
        reply: asString(props.reply) ?? "",
      }
    case "question.asked":
      return { type: "question.asked", directory: dir, request: props as unknown as QuestionRequestPayload }
    case "question.replied":
      return {
        type: "question.replied",
        directory: dir,
        sessionID: asString(props.sessionID) ?? "",
        requestID: asString(props.requestID) ?? "",
        answers: (props.answers as string[][]) ?? [],
      }
    case "question.rejected":
      return {
        type: "question.rejected",
        directory: dir,
        sessionID: asString(props.sessionID) ?? "",
        requestID: asString(props.requestID) ?? "",
      }
    case "todo.updated":
      return {
        type: "todo.updated",
        directory: dir,
        sessionID: asString(props.sessionID) ?? "",
        todos: (props.todos as unknown as TodoDto[]) ?? [],
      }
    case "command.executed":
      return {
        type: "command.executed",
        directory: dir,
        name: asString(props.name) ?? "",
        sessionID: asString(props.sessionID) ?? "",
        arguments: asString(props.arguments) ?? "",
        messageID: asString(props.messageID) ?? "",
      }
    case "file.edited":
      return { type: "file.edited", directory: dir, file: asString(props.file) ?? "" }
    case "file.watcher.updated":
      return { type: "file.watcher.updated", directory: dir, file: asString(props.file) ?? "", event: asString(props.event) ?? "" }
    case "vcs.branch.updated":
      return { type: "vcs.branch.updated", directory: dir, branch: asString(props.branch) }
    case "server.connected":
      return { type: "server.connected", directory: dir }
    case "pty.created":
      return { type: "pty.created", directory: dir, pty: props.info }
    case "pty.updated":
      return { type: "pty.updated", directory: dir, pty: props.info }
    case "pty.exited":
      return { type: "pty.exited", directory: dir, id: asString(props.id) ?? "", exitCode: asNumber(props.exitCode) }
    case "pty.deleted":
      return { type: "pty.deleted", directory: dir, id: asString(props.id) ?? "" }
    case "server.instance.disposed":
      return { type: "server.instance.disposed", directory: dir, disposedDirectory: asString(props.directory) ?? "" }
    default:
      return null
  }
}
