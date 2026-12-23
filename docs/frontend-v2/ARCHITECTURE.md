# Frontend Architecture

## Stack

- React 19 + TypeScript + Vite 8.
- React Router `HashRouter` for static/Electron compatibility.
- TanStack Query for server state, caching and invalidation.
- Zustand for shell, detail, theme, toast and realtime UI state.
- Zod for task form and runtime validation.
- Lucide for icons.
- CSS Variables and modular global stylesheets for the design system.
- Vitest + Testing Library for unit/component tests.
- Playwright for browser E2E and visual capture.

## Directory map

```text
src/
  app/          providers, router shell, navigation metadata
  layouts/      application shell
  pages/        routed pages
  features/     task, run, inbox, Agent, settings and tools modules
  components/   ui, navigation, data-display
  hooks/        queries, persistent UI state
  stores/       theme, shell, realtime
  services/     api, stream, desktop bridge
  schemas/      Zod task schema
  styles/       tokens, base, shell, components, pages
  types/        upstream and Workbench data models
  utils/        formatting, diff, class names
  tests/        unit and component tests
```

## Data flow

1. `server.mjs` injects a per-process token into the V2 index.
2. `services/api/client.ts` sends token-authenticated same-origin requests.
3. TanStack Query owns server snapshots and invalidates after actions.
4. `FactStream` reads `/api/stream`, updates the cursor and debounces snapshot refreshes by 220 ms.
5. SSE refreshes update query data without remounting pages or forms.
6. Local form state, filters and details remain in React/Zustand/session storage.

## Routing and loading

- Hash routes avoid server rewrite requirements.
- Pages are lazy-loaded; the initial JS chunk is approximately 366 kB before gzip.
- Unknown routes redirect to Overview.
- Task editor supports `/tasks/new`, `/tasks/:id/edit`, duplication and Codex thread import.

## Forms and conflicts

- Task drafts autosave to `localStorage`; secrets are never drafted.
- Zod validates required fields; upstream `parseRules` remains authoritative.
- HTTP 409 preserves the draft, fetches the latest rules and offers a line-level diff.
- Existing manual-rule trigger types are preserved on edit.
- Per-task model/effort/access/tier overrides clone Agent configs only when needed.

## Security

- Electron keeps `contextIsolation`, `sandbox` and `nodeIntegration: false`.
- Preload exposes only directory/file choosers.
- Server remains loopback-only and token-authenticated.
- CSP remains `self`-only.
- Secret values are revealed only through explicit actions and are not logged.
- No backend execution mechanism was rewritten.

## Packaging

- `npm run build` writes `public/v2/`.
- `server.mjs` serves V2 at `/`; `/?legacy=1` retains the previous client for regression comparison.
- `npm run build:win` packages static assets, server, plugins and Node runtime.
- Frontend dependencies are build-time only and are not shipped as runtime Node modules.
