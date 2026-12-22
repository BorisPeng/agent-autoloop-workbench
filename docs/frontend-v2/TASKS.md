# Frontend V2 Task Ladder

| Rung | Feature | Acceptance check | Tier | Status |
| --- | --- | --- | --- | --- |
| F0 | React/Vite spine served by existing adapter | `npm run build` and V2 HTML/assets load with token | MUST | complete |
| F1 | Design system, themes, shell and navigation | `npm run typecheck` + shell interaction tests | MUST | complete |
| F2 | Typed API, query cache and SSE synchronization | API/stream tests + stale-response checks | MUST | complete |
| F3 | Overview, Inbox and Runs | isolated-hub browser flow + screenshots | MUST | complete |
| F4 | Tasks, task editor and Rules/Schedules | create/edit/run/pause/replay browser flow | MUST | complete |
| F5 | Codex, Agents/resources and Settings/tools | capability-aware flows + secret safety tests | MUST | complete |
| F6 | Command palette, details, drafts and responsive states | keyboard/E2E tests + multi-size screenshots | MUST | complete |
| F7 | Three visual review rounds | `VISUAL_REVIEW.md` with before/after evidence | MUST | complete |
| F8 | Full regression and Windows build | `npm test`, new suites, `npm run build:win` | MUST | complete |
| F9 | Final documentation and parity report | `FINAL_REPORT.md` + parity checklist | MUST | complete |

## Working rules

- One rung at a time; earlier checks stay green.
- No fake data or hidden stubs in production paths.
- Every backend change is minimal and tested.
- Commits are small and scoped after a verified stage.
- No push, merge or remote mutation.
