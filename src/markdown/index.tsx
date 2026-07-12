import { useEffect, useMemo, useState } from "react"
import ReactMarkdown from "react-markdown"
import remarkGfm from "remark-gfm"
import { codeToHtml } from "shiki"
import { useSettingsStore } from "@/store/settings"

const cache = new Map<string, string>()

export function CodeBlock({ code, lang }: { code: string; lang?: string }) {
  const showLineNumbers = useSettingsStore((s) => s.showLineNumbers)
  const key = `${lang ?? "text"}::${code}`
  const cached = useMemo(() => cache.get(key), [key])
  const [html, setHtml] = useState<string | null>(cached ?? null)
  useEffect(() => {
    let active = true
    if (cached) return
    void codeToHtml(code, { lang: lang && lang !== "" ? lang : "text", theme: "github-dark-default" })
      .then((h) => {
        if (!active) return
        cache.set(key, h)
        setHtml(h)
      })
      .catch(() => {
        if (!active) return
        const esc = code.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
        setHtml(`<pre class="oc-md-fallback"><code>${esc}</code></pre>`)
      })
    return () => {
      active = false
    }
  }, [code, lang, key, cached])
  return <div className={`oc-md-code${showLineNumbers ? " show-ln" : ""}`} dangerouslySetInnerHTML={{ __html: html ?? `<pre class="oc-md-fallback"><code></code></pre>` }} />
}

export function Markdown({ children }: { children: string }) {
  return (
    <div className="oc-md">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          code({ className, children }) {
            const text = String(children ?? "")
            const match = /language-(\w+)/.exec(className ?? "")
            const isBlock = text.includes("\n") || !!match
            if (!isBlock) return <code className="oc-md-inline-code">{text}</code>
            const code = text.replace(/\n$/, "")
            return <CodeBlock code={code} lang={match?.[1]} />
          },
          a({ children, href }) {
            return <a href={href} target="_blank" rel="noreferrer noopener">{children}</a>
          },
        }}
      >
        {children}
      </ReactMarkdown>
    </div>
  )
}
