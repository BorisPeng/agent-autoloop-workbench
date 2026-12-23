# Test Report

## Baseline — 2026-12-23

| Command | Result | Notes |
| --- | --- | --- |
| Workbench `npm test` | PASS | 5 passed, 1 skipped, 0 failed; skip requires packaged executable |
| Upstream `npm ci` | PASS | 5 packages, 0 vulnerabilities |
| Upstream `npm run typecheck` | PASS | Initially unavailable before `npm ci`; passed after install |
| Upstream focused `state/rules/http/cli-runs` | PASS | 39 passed |
| Upstream `npm run test:quick` | FAIL / TIMEOUT | Multiple Windows/platform/install/tooling cases failed; command stopped at 600s |

The upstream full-suite output included failures in delivery mocking, desktop notifications, DSH, installer/service/update and Unix-oriented cases. Since this change updated the upstream checkout but did not modify upstream source, these are recorded as environment/baseline limitations. Focused tests covering the state and API surfaces used by Workbench passed.

## V2 validation

| Date | Command | Result | Notes |
| --- | --- | --- | --- |
| 2026-12-23 | `npm run typecheck` | PASS | TypeScript strict check |
| 2026-12-23 | `npm run build` | PASS | Vite production build; initial chunk ~366 kB before gzip |
| 2026-12-23 | `npm test` | PASS | 8 unit/component tests; 6 Node integration tests; 1 packaged test skipped without exe |
| 2026-12-23 | `WORKBENCH_DESKTOP_EXE=… npm test` | PASS | 8 unit/component tests; 7 Node tests including packaged desktop; 0 skipped |
| 2026-12-23 | `npm run test:e2e` | PASS | 4 Playwright tests against isolated fixture hub |
| 2026-12-23 | Packaged Electron test | PASS | V2 startup, task save, secret save, event send, service cleanup |
| 2026-12-23 | Packaged Electron with `WORKBENCH_TEST_NO_SYSTEM_NODE=1` | PASS | Embedded Node runtime copied and used |
| 2026-12-23 | `npm run build:win` | PASS | NSIS 2.0.0 x64 installer produced; unsigned |
| 2026-12-23 | Visual rounds 1–3 | PASS | 41 screenshots; final browser error list empty; no horizontal overflow |
| 2026-12-23 | `npm audit` | WARN | 10 transitive build-tool advisories remain (5 moderate, 5 high); critical advisory fixed |

## E2E coverage

- V2 shell and live connection status.
- `Ctrl+K` command palette navigation.
- Task list/detail panel.
- Task editor validation and real rules API save.
- Inbox ask-option answer and queue refresh.
- Event submission/outcome.
- Light theme persistence.

## Desktop coverage

- Packaged executable launches its own loopback server.
- V2 index and lazy assets load.
- Electron preload remains narrow; `window.require` is undefined.
- Task creation and scheduled task creation write valid rules.
- Connection editor redacts secrets by default.
- Environment secret creation writes `secrets.env`.
- Event send uses source-key authentication.
- Closing the window stops the Workbench server.
