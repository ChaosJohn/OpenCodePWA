import { useState } from "react"
import { useQuestionStore } from "@/store/questions"
import { Button } from "@/components/tui"
import { StatusDot } from "@/components/tui"
import type { QuestionRequestDto } from "@/lib/types"

const EMPTY: QuestionRequestDto[] = []

export function QuestionPanel({ sessionId }: { sessionId: string }) {
  const questions = useQuestionStore((s) => s.pending[sessionId] ?? EMPTY)
  const reply = useQuestionStore((s) => s.reply)
  const reject = useQuestionStore((s) => s.reject)

  if (questions.length === 0) return null

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "var(--oc-space-3)", padding: "0 var(--oc-space-4) var(--oc-space-3)" }}>
      {questions.map((req) => (
        <QuestionCard key={req.id} request={req} onReply={(answers) => void reply(req.id, answers)} onReject={() => void reject(req.id)} />
      ))}
    </div>
  )
}

function QuestionCard({ request, onReply, onReject }: { request: QuestionRequestDto; onReply: (answers: string[][]) => void; onReject: () => void }) {
  const [answers, setAnswers] = useState<Record<number, string[]>>({})

  function toggle(qIdx: number, option: string, multiple: boolean) {
    setAnswers((prev) => {
      const cur = prev[qIdx] ?? []
      if (multiple) {
        return { ...prev, [qIdx]: cur.includes(option) ? cur.filter((o) => o !== option) : [...cur, option] }
      }
      return { ...prev, [qIdx]: [option] }
    })
  }

  function submit() {
    const result = request.questions.map((_, i) => answers[i] ?? [])
    onReply(result)
  }

  const allAnswered = request.questions.every((_, i) => (answers[i] ?? []).length > 0)

  return (
    <div className="oc-panel" style={{ padding: "var(--oc-space-3)", border: "1px solid var(--oc-warning, var(--oc-border))" }}>
      {request.questions.map((q, qi) => (
        <div key={qi} style={{ marginBottom: qi < request.questions.length - 1 ? "var(--oc-space-3)" : 0 }}>
          {q.header ? <div style={{ fontWeight: 700, marginBottom: "var(--oc-space-1)" }}>{q.header}</div> : null}
          <div style={{ marginBottom: "var(--oc-space-2)" }}>{q.question}</div>
          {q.options.length > 0 ? (
            <div style={{ display: "flex", flexDirection: "column", gap: "var(--oc-space-1)" }}>
              {q.options.map((opt) => {
                const selected = (answers[qi] ?? []).includes(opt.label)
                return (
                  <button
                    key={opt.label}
                    onClick={() => toggle(qi, opt.label, q.multiple ?? false)}
                    style={{
                      textAlign: "left",
                      padding: "var(--oc-space-1) var(--oc-space-2)",
                      border: `1px solid ${selected ? "var(--oc-primary)" : "var(--oc-border)"}`,
                      background: selected ? "var(--oc-bg-element)" : "transparent",
                      color: "var(--oc-text)",
                      cursor: "pointer",
                    }}
                  >
                    <span style={{ fontWeight: 600 }}>{opt.label}</span>
                    {opt.description ? <span className="oc-muted" style={{ marginLeft: "var(--oc-space-2)", fontSize: 11 }}>{opt.description}</span> : null}
                  </button>
                )
              })}
            </div>
          ) : null}
        </div>
      ))}
      <div className="oc-row" style={{ justifyContent: "flex-end", gap: "var(--oc-space-2)", marginTop: "var(--oc-space-3)" }}>
        <Button onClick={onReject}>Reject</Button>
        <Button variant="primary" onClick={submit} disabled={!allAnswered}><StatusDot kind="input" /> Reply</Button>
      </div>
    </div>
  )
}
