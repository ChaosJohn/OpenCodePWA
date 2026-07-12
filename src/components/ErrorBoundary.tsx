import { Component, type ErrorInfo, type ReactNode } from "react"

interface Props {
  children: ReactNode
}
interface State {
  error: Error | null
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null }

  static getDerivedStateFromError(error: Error): State {
    return { error }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("[ErrorBoundary]", error, info.componentStack)
  }

  reset = () => this.setState({ error: null })

  render() {
    if (this.state.error) {
      return (
        <div style={{ padding: 24, color: "var(--oc-error)" }}>
          <strong style={{ display: "block", marginBottom: 8 }}>Something crashed rendering this screen.</strong>
          <pre style={{ whiteSpace: "pre-wrap", wordBreak: "break-word", fontSize: 12 }}>{this.state.error.message}</pre>
          <button className="oc-btn" style={{ marginTop: 12 }} onClick={this.reset}>Retry</button>
        </div>
      )
    }
    return this.props.children
  }
}
