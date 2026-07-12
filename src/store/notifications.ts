import { useConnectionStore } from "@/store/connection"
import { getSettings } from "@/store/settings"
import type { OpenCodeEvent } from "@/lib/events"
import type { PermissionV2RequestDto, QuestionDto } from "@/lib/types"

let subscribed = false

function notify(title: string, body: string): void {
  try {
    if (typeof Notification === "undefined") return
    if (Notification.permission !== "granted") return
    if (!document.hidden) return
    new Notification(title, { body, tag: title })
  } catch { /* ignore */ }
}

function summarizeQuestions(qs: QuestionDto[]): string {
  const first = qs[0]
  if (!first) return "AI has a question."
  const extra = qs.length > 1 ? ` (+${qs.length - 1} more)` : ""
  return `${first.header ?? ""}${first.header ? ": " : ""}${first.question ?? ""}${extra}`.trim()
}

function summarizePermission(p: PermissionV2RequestDto): string {
  const res = (p.resources ?? []).join(", ")
  return `${p.action ?? "action"}${res ? ` — ${res}` : ""}`
}

function handler(event: OpenCodeEvent): void {
  const s = getSettings()
  if (!s.notificationsEnabled) return
  switch (event.type) {
    case "permission.asked":
      if (s.notifyPermissions) notify("Permission requested", "A tool needs your approval.")
      break
    case "permission.v2.asked":
      if (s.notifyPermissions) notify("Permission requested", summarizePermission(event.permission))
      break
    case "question.asked":
      if (s.notifyQuestions) notify("AI question", summarizeQuestions(event.request.questions ?? []))
      break
    case "session.idle":
      if (s.notifyOnCompletion) notify("Agent finished", `Session ${event.sessionID.slice(0, 8)} is now idle.`)
      break
    default:
      break
  }
}

export function subscribeNotificationSink(): void {
  if (subscribed) return
  subscribed = true
  useConnectionStore.getState()._attachSink({ onEvent: handler })
}
