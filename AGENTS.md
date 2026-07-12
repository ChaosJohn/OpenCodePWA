# P4OC Web — Agent instructions

Web/PWA port of [P4OC](./P4OC) (the Android client for the [OpenCode](https://github.com/sst/opencode) server).
The original Android project lives under `./P4OC/` and is kept as a reference; **do not edit it from this root project**. Its `AGENTS.md` is Android-specific and does not apply here.

## Commands

```bash
npm run dev        # Vite dev server on :5173
npm run typecheck  # tsc -b --noEmit (run before finishing any task)
npm run build      # tsc -b && vite build -> dist/
npm run preview    # serve the built dist/
```

There is no separate linter; `typecheck` is the gate. Keep it green.

## Stack

Vite 6 + React 19 + TypeScript (strict) + react-router-dom 7. State via `zustand`.
PWA via `vite-plugin-pwa`. SSE via `@microsoft/fetch-event-source`.
Markdown via `react-markdown` + `remark-gfm`; code highlighting via `shiki`.
Terminal: `@xterm/xterm` + `@xterm/addon-fit` (PTY screen is a stub for now).

## Layout

```
src/
  lib/         api client, sse client, pty ws client, types (DTOs as TS), event parser,
               proxy helpers, diff utils, storage utils
  store/       zustand stores: connection, session, chat, todos, ui
  theme/       theme context, css-var application, bundled theme list
  components/  tui/ (shared TUI primitives + menu + icons), chat/ (message + todo rendering),
               ErrorBoundary, AppShell
  screens/     setup, sessions, chat, session-children, files, diff, providers, settings,
               terminal, oauth-callback
  markdown/    react-markdown renderer + shiki
public/
  themes/      OpenCode theme JSON files (catppuccin, dracula, nord, ...)
  icons/       PWA icons
```

## Conventions (web port)

- `@/` alias → `src/`.
- All OpenCode REST endpoints are called at the **server root** (e.g. `<server>/session`, `<server>/global/event`). No `/app/` prefix. Pass `directory` query param for workspace scoping; never invent a global/default workspace.
- Auth: HTTP Basic (user `opencode`, password from setup). Persist `{url, password}` in `localStorage`. Send `Authorization` header on every fetch and on the SSE stream.
- Colors: drive everything through CSS variables under `:root` (`--oc-bg`, `--oc-text`, …) applied from the active OpenCode theme JSON. Do not hardcode hex values in components.
- TUI aesthetic: monospaced where it matters, 0 border-radius, flat, status-dot semantics below.
- Status dots: connected/idle = muted/success (no motion); running/busy = accent + spinner/pulse; awaiting input = warning pulse; error = error color; never fake percentages.
- No comments in code unless asked.
- Mobile-first + responsive: side rail on wide screens, bottom nav on phones. Keep agent/code workspace maximized; prefer overflow/long-press menus over persistent chrome.

## Implemented features (originally deferred)

- **Embedded PTY terminal** (`/terminal`): list/create/delete PTY sessions and connect an xterm
  terminal to the server's `/pty/{id}/connect` WebSocket. Browser WebSockets cannot set the
  `Authorization` header, so cross-origin terminals are routed through the same `/__oc` dev/preview
  WS proxy (`installWsProxy` in `vite.config.ts`), which does a raw TCP/TLS upgrade with auth
  injected and pipes frames through untouched. **Production** static hosting has no proxy, so PTY
  over a remote (cross-origin) server needs a WS-capable reverse proxy that injects auth, or an
  auth-less server WS. Same-origin production (app + API behind one reverse proxy) works directly.
- **Session actions**: fork (from latest assistant reply), share/unshare (copies share URL),
  summarize, revert/unrevert — in the chat screen's overflow menu. Sub-sessions list at
  `/sessions/children/:id` (child sessions forked by sub-agents).
- **Todos UI**: collapsible todo panel in the chat screen; loads via `getSessionTodos` and updates
  live from `todo.updated` SSE events.
- **Provider/agent/model read-only views** (`/providers`): providers + models (status, context
  length, costs, capabilities) and agents. Provider OAuth "Authorize" button calls
  `authorizeProvider` and opens the returned URL.
- **OAuth** (first version, untested against a real provider): `/oauth/callback` route captures
  `code`/`state`/`provider` from the URL and posts `oauthCallback`. The redirect URL the provider
  returns to must point back at the PWA; confirm against your provider's `redirect_uri`.

## Out of scope (still deferred)

- Multi-tab sub-agent workspace (the Android tab manager). Sub-sessions are viewable/openable but
  not as parallel tabs.
- Provider/agent/model **editing** (read-only views only; editing lives in the OpenCode config).
- Full OAuth provider flows with token refresh / enterprise URLs.


## CORS / connecting to a server

Unlike the Android app, a web client is subject to browser CORS rules. The
OpenCode REST endpoints (`/session`, `/global/event`, …) and the SSE stream are
called cross-origin from the PWA.

**Dev / preview (built-in proxy).** This project ships a Vite dev/preview
middleware (`opencode-dev-proxy` in `vite.config.ts`) that exposes a same-origin
endpoint `/__oc/*`. When the configured server URL is on a different origin
than the app, the API client and SSE client automatically route requests through
`/__oc` and pass the real target via the `x-oc-target` header; the middleware
forwards to the real server (streaming the SSE response) and adds permissive
CORS headers. This means `npm run dev` (and `npm run preview`) connect to a
LAN/OpenCode server with **no CORS error** and **no reverse proxy needed**.

**Production (static hosting).** There is no Vite server to proxy, so the
built-in proxy is unavailable. Either:

- Serve the PWA and the OpenCode API from the **same origin** (e.g. a reverse
  proxy that forwards `/session`, `/global/event`, … to the OpenCode server).
  Then the app calls same-origin directly.
- Or make the OpenCode server itself send `Access-Control-Allow-Origin` (and
  allow `Authorization` on the preflight `OPTIONS`).

The app always takes the user-entered server URL; it switches to the proxy
automatically when that origin differs from the page origin.



## Reference: original Android source

DTOs and API shape: `P4OC/app/src/main/java/dev/blazelight/p4oc/data/remote/dto/`.
API interface: `P4OC/app/src/main/java/dev/blazelight/p4oc/core/network/OpenCodeApi.kt`.
SSE handling: `P4OC/app/src/main/java/dev/blazelight/p4oc/core/network/OpenCodeEventSource.kt`.
Theme JSON format: `public/themes/*.json` (copied from `P4OC/app/src/main/assets/themes/`).
