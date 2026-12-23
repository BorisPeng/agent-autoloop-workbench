# Architecture and Product Decisions

## Assumption ledger

ASK mode: `never` (the user requested autonomous execution). Interface and semantic choices are declared before dependent code.

| ID | Under-determined point | Chosen | Class | Source |
| --- | --- | --- | --- | --- |
| A-001 | How to host the SPA in the existing static server | HashRouter with Vite base `/v2/`; server serves `public/v2/index.html` at `/` | interface | default |
| A-002 | Whether to replace all backend behavior | Keep `server.mjs`, Electron security and upstream execution unchanged; only add static asset serving | semantic | user |
| A-003 | Meaning of “task” in the new UI | A task is an upstream rule configuration, distinct from a run/round | semantic | default |
| A-004 | Missing token/cost values | Show “未上报/不可用”; never coerce to zero | semantic | user |
| A-005 | Unsupported upstream telemetry | Show an explicit unavailable state; no fabricated progress, logs, file changes or trends | semantic | user |
| A-006 | Theme default | Dark by default; light and system options stored locally | interface | user |
| A-007 | Sidebar resize/collapse persistence | Local UI preference; does not affect business data | interface | default |
| A-008 | Form drafts | localStorage per task editor; secrets are never drafted | semantic | default |
| A-009 | Navigation state retention | Keep per-page UI filters in module stores; do not retain secrets | interface | default |
| A-010 | Command palette scope | Loaded pages/tasks/runs plus navigation and safe actions; dangerous actions retain confirmation | semantic | default |
| A-011 | Package version for the rebuilt product | Bump Workbench to `2.0.0` | interface | default |
| A-012 | Frontend dependency placement | Build-time only; Vite bundles them into static assets and Electron does not ship Node modules | interface | default |
| A-013 | Legacy client during migration | Keep `/?legacy=1` as a regression fallback while V2 is the default | interface | default |

## Technology choices

- React + TypeScript + Vite: component boundaries, type safety and standard tooling.
- React Router HashRouter: no server rewrite and safe Electron/static hosting.
- Zustand: small local UI stores for shell, details and command palette.
- TanStack Query: server cache, retries, invalidation and stale-response protection.
- Zod: runtime validation for forms and API boundaries.
- Lucide: one consistent professional icon set.
- Plain CSS Variables + CSS modules: full control over the Linear-style design system without utility-class noise.
- Vitest + Testing Library: component/unit tests.
- Playwright: browser E2E and screenshot automation using an installed Chromium/Edge binary.

## Rejected alternatives

- Tailwind was not selected because the product needs a tightly controlled token system and dense custom layouts; CSS Variables are simpler to audit.
- A full component framework was not selected; the app uses a small set of accessible primitives to avoid dependency and bundle overhead.
- Rewriting the backend was rejected as unnecessary and risky.
- Fake trend/progress data was rejected explicitly by the product requirements.
