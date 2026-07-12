export const PROXY_PREFIX = "/__oc"

export function shouldProxy(target: string): boolean {
  try {
    return new URL(target).origin !== window.location.origin
  } catch {
    return false
  }
}

export function proxyHeaders(target: string): Record<string, string> {
  return { "x-oc-target": encodeURIComponent(target) }
}
