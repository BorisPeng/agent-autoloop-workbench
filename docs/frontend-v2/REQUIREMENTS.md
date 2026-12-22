# Frontend V2 Requirements

## Product

- Dark-first, Linear-inspired desktop workbench with an independently designed light theme.
- High information density without template-like card grids, neon effects or decorative charts.
- Real data only. Missing, unavailable and unreported values are labelled explicitly.
- Existing functionality remains available; navigation and layout may change.

## Application shell

- Native Windows title bar remains in use.
- Collapsible, width-adjustable grouped sidebar with live hub status.
- Breadcrumbs, global search, quick create, notifications and common actions.
- Hash-based routing so static/Electron hosting requires no server rewrite.
- Command palette with `Ctrl+K`, keyboard navigation and safe action routing.
- Resizable right-side detail panel; modals only for focused or destructive workflows.

## Information architecture

- Workspace: Overview, Inbox, Tasks, Runs.
- Automation: Rules & schedules, Codex continuations, Events, Rechecks/replay.
- Resources: Agents, Models & usage, Notification channels, Plugins & tools.
- System: Services, Settings, Diagnostics.
- Unsupported or unavailable capabilities are hidden or explained, never presented as working.

## Page requirements

- Overview: active/queued work, attention, today, recent runs, Agent health, quota limits, spending, service and upcoming schedules.
- Tasks: searchable/filterable list with right-side details, create/edit/duplicate/run/pause/resume/history actions.
- Task editor: basic/advanced sections, Agent-specific fields, long prompt, directory picker, validation, cron preview, draft retention and conflict handling.
- Run detail: real status, timing, Agent, trigger events, usage, session and CLI timeline; no fabricated progress or hidden model reasoning.
- Runs: dense table/list, filters, reliable pagination, detail panel and copyable IDs.
- Inbox: Linear-style queue and detail view preserving ask/notice/answer/resolve semantics.
- Scheduling: rules, external schedules, pauses, skipped events, replay and rechecks without changing upstream timezone/cron behavior.
- Codex: bound threads, prompts, cadence, quota recovery, pause/resume and conflict-aware manual continuation.
- Resources: real Agent/channel/source data, quota state, usage categories and unreported values.
- Settings: grouped connection, appearance, services, environment, secrets, plugins, backup, diagnostics and about views.

## Interaction and state

- Loading, empty, no-result, partial, offline, permission, conflict, success and failure states.
- SSE reconnection and stale-response protection.
- Refreshes preserve form input, focus, filters, scroll and selected details.
- Short 120–220 ms transitions and `prefers-reduced-motion` support.
- Windows layouts at 1280×720, 1440×900, 1920×1080 and 2560×1440, including 125%/150% zoom.
- Long Chinese text and long paths wrap without hiding primary actions.

## Engineering

- React + TypeScript + Vite.
- Modular pages/features/components/services/stores/types/schemas/styles/tests.
- Typed API client and independent SSE stream service.
- Server snapshots and local UI state remain separate.
- Zod validation at form/API boundaries.
- No Electron security relaxation and no direct filesystem/shell exposure.
- Component, interaction, API integration and E2E tests with real result reporting.
- Windows build remains reproducible.

## Acceptance evidence

- Existing Workbench tests remain green or have an explicit, justified update.
- New tests cover API typing/validation, critical interactions and real isolated-hub flows.
- Core pages are screenshotted in both themes and at multiple sizes.
- Three visual rounds produce recorded, meaningful changes.
- Final report lists verified, deferred and environment-limited items.
