# API Mapping

All browser calls use the `x-workbench-token` injected into the V2 index. The token is never persisted.

## Static routes

| Route | Purpose |
| --- | --- |
| `GET /` | V2 index with per-process token injection |
| `GET /v2/*` | Built V2 assets only; path traversal is rejected |
| `GET /?legacy=1` | Previous client retained for regression comparison |

| Endpoint | Purpose | V2 service |
| --- | --- | --- |
| `GET /api/info` | Local paths, Node/CLI and upstream version | `api.client` |
| `GET /api/health` | Hub health and commit | `api.client` |
| `GET /api/capabilities` | Upstream feature detection | `api.client` |
| `GET /api/local-worker` | Local worker name for Codex threads | `api.client` |
| `GET /api/models` | Codex model cache | `api.client` |
| `GET /api/runtime` | Workbench-managed runtime | `api.client` |
| `POST /api/runtime` | Start/stop managed runtime | `api.client` |
| `GET /api/state?before=` | Hub snapshot/history page | `api.client` |
| `GET /api/stream?after=` | SSE facts | `stream.client` |
| `GET /api/why/:id` | Run trace from upstream | `api.client` |
| `GET /api/history?rule=&before=` | Finished-run history | `api.client` |
| `POST /api/event-outcome` | Event routing/run outcome | `api.client` |
| `GET/POST /api/rules` | Read/validate/save rules with hash | `api.client` |
| `GET/POST /api/settings/config` | Connection settings with hash | `api.client` |
| `GET/POST /api/settings/secrets` | Raw env settings with hash | `api.client` |
| `GET /api/secrets` | Env names/hash | `api.client` |
| `GET /api/secrets/value?name=` | Reveal one secret | `api.client` |
| `POST /api/secrets` | Set/remove one secret | `api.client` |
| `POST /api/probe` | Start isolated conformance check | `api.client` |
| `POST /api/action` | answer/resolve/cancel/pause/resume/run/replay/event | `api.client` |
| `POST /api/cli` | Synchronous allowed CLI command | `api.client` |
| `POST /api/jobs` | Background allowed CLI command | `api.client` |
| `GET /api/jobs` | Recent background jobs | `api.client` |
| `GET /api/jobs/:id` | Job output/status | `api.client` |

## State model

`/api/state` returns:

- `now`, `seq`, `timezone`, `nextBefore`, `hasMore`
- `totals`, `spending.today`, `spending.week`
- `cards`, `recentCards`, `runs`, `lines`, `timers`
- `agents`, `channels`, `sources`, `pauses`, `skipped`, `elsewhere`
- `unrouted`, `blocked`

Run states: `queued`, `claimed`, `unknown`, `done`, `nothing`, `failed`, `cancelled`.
Card states: `open`, `decided`, `closed`.

## Compatibility rules

- Capability flags gate newer UI. Older upstream versions retain core tasks, cards, runs and tools.
- `usage: null` and missing cost/token fields are rendered as “未上报”, never zero-filled.
- A queued run whose Agent is limited is displayed as waiting for quota without changing its real state.
- Cron text/timezone is displayed from upstream state; the client does not calculate a replacement schedule unless explicitly labelled as a preview.
- HTTP 409 is a configuration conflict and triggers reload/diff UI rather than an overwrite.
