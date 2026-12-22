# Frontend V2 Audit

## Baseline

- Workbench repository: `BorisPeng/agent-autoloop-workbench`
- Development branch: `feat/v2-linear-frontend`
- Workbench base commit: `19f939388be86151a0d0042f4a9aab6a4d6b4cf4`
- Upstream repository: `KKKKhazix/agent-autoloop`
- Upstream updated from `dc86ac9` (`v1.12.4`) to `750526abf22c0b457c0aad20ea3c7fb1e65653ed` (`main`) by fast-forward.
- Audit date: 2026-12-23.

## Existing frontend

The current client is a six-page vanilla JavaScript application:

| File | Responsibility |
| --- | --- |
| `public/index.html` | Static shell, navigation, dialog and toast hosts |
| `public/app.js` | API calls, SSE loop, page rendering, actions and tools |
| `public/forms.js` | Task form, schedule picker, generic settings tree, delivery and secrets forms |
| `public/style.css` | Single global stylesheet |

The implementation is functional but couples data fetching, HTML generation, form state, business actions and presentation. Long minified-style lines make changes risky. Navigation and page state are global variables. A full render replaces the view and can destroy focus, filters and scroll position.

## Existing capabilities

- Snapshot dashboard with run, card, Agent, channel, rule, timer and spending summaries.
- Open/recent card handling with ask/notice semantics, choice or text answers, and explicit resolution.
- Run history, pagination, per-rule history, wakeup summaries, stop/cancel and `why` timeline via CLI.
- Rule pause/resume/run/replay, skipped-event inspection and external schedule display.
- Guided task creation/editing with Agent capability detection, model cache, effort, tier, access, concurrency, session title, event and cron triggers.
- Codex thread continuation tasks and quota recovery display.
- Delivery Agent configuration.
- Agent/source/channel views and generic rules editing.
- Connection settings, environment variables, secret reveal/replace/remove, service/runtime controls, key/plugin/backup/restore/update/uninstall jobs.
- Event submission/preview/outcome, try flow, protocol probe, MCP information and guided CLI tools.

## Backend and desktop integration

- `server.mjs` listens only on `127.0.0.1`, injects a per-process token and proxies authenticated requests to the upstream hub.
- API routes cover info, health, capabilities, models, runtime, state, SSE, history, rules, settings, secrets, event outcome, actions, CLI jobs and protocol probes.
- File writes use hashes and `atomic-write.mjs`; conflicts return HTTP 409.
- Electron uses `contextIsolation`, `sandbox`, `nodeIntegration: false`, a narrow preload bridge and navigation/window-open restrictions.
- The packaged app includes `public/` and a Node runtime; it does not bundle the upstream engine.

## Test baseline

- Workbench `npm test`: 5 passed, 1 skipped (packaged desktop test requires `WORKBENCH_DESKTOP_EXE`), 0 failed.
- Upstream `npm run typecheck`: passed after installing locked dev dependencies.
- Upstream focused state/rules/HTTP/history tests: 39 passed.
- Upstream `npm run test:quick`: attempted on Windows; multiple platform/install/tooling cases failed and the command hit the 600-second limit. This is recorded as an environment-limited full-suite result, not a pass.

## Migration risks

1. Replacing HTML-string rendering can silently drop less common tools or validation behavior.
2. SSE refreshes must not overwrite drafts, filters, selected details or scroll positions.
3. Rules use names as stable identifiers; renaming has historical-card implications.
4. Missing usage values are not zero and must remain distinguishable.
5. Cron and timezone semantics belong to upstream; the client must not reinterpret them.
6. Codex thread tasks require local worker/plugin checks and conflict-safe scheduling.
7. Secret values and tokens must never enter logs, fixtures, screenshots or Git.
8. Existing Electron security and packaging behavior must remain intact.
9. The client must gracefully support older upstream versions through capability flags.
10. Static asset serving and CSP must be updated without exposing arbitrary files.

## Audit conclusion

The backend is a capable, security-conscious adapter and should remain mostly unchanged. The main risk is presentation/state coupling in the vanilla client. A modular React client with a narrow API layer, separate SSE synchronization and token-driven components is the appropriate migration path.
