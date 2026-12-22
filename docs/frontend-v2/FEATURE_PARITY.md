# Feature Parity

Status legend: ** migrated** (implemented and tested), **ported** (implemented, validation pending), **compat** (legacy flow intentionally retained), **deferred** (not yet migrated).

| Existing capability | Legacy source | V2 destination | Status |
| --- | --- | --- | --- |
| Snapshot overview | `overview()` | Overview page | migrated |
| Open/recent cards | `cardsPage()` | Inbox page | migrated |
| Answer choice/text | `showCard()` | Inbox detail | migrated |
| Notice acknowledgement | `showCard()` | Inbox detail | migrated |
| Resolve with reason | `showCard()` | Inbox detail | migrated |
| Run list and status filters | `runsPage()` | Runs page | migrated |
| Older state pagination | `older` action | Runs API hook | migrated |
| Per-rule history | `showHistory()` | Runs filters/history | migrated |
| Wakeup statistics | `wakeups` action | Rules/rechecks | migrated |
| Run stop | `cancel` action | Run detail | migrated |
| Run timeline | `why` CLI job | Run detail | migrated |
| Rule list | `ruleRows()` | Tasks/rules pages | migrated |
| Pause/resume | rule actions | Task/rule detail | migrated |
| Manual run | `showRun()` | Task/rule detail | migrated |
| Skipped events/replay | pause/replay actions | Rules page | migrated |
| External schedules | `elsewhere` | Scheduling page | migrated |
| Task create/edit | `showTaskForm()` | Task editor | migrated |
| Agent model/effort/tier/access | task form | Task editor | migrated |
| Schedule picker | `schedulePicker()` | Task editor | migrated |
| Codex thread tasks | pinned task form | Codex page/editor | migrated |
| Delivery Agent form | `showDeliveryAgent()` | Agents/settings | migrated |
| Agent/source/channel views | `connectionsPage()` | Resources pages | migrated |
| Generic rules tree | `showTreeEditor()` | Advanced settings | migrated |
| Connection settings | config tree | Settings | migrated |
| Environment variables | `showSecrets()` | Settings | migrated |
| Secret reveal/replace/remove | secret actions | Settings | migrated |
| Runtime controls/log | `showRuntime()` | Services | migrated |
| Service install/remove | service jobs | Services | migrated |
| Init/join | setup forms | Services | migrated |
| Key management | manage actions | Settings/security | migrated |
| Plugin install | manage action | Plugins & tools | migrated |
| Backup/restore/update/uninstall | manage actions | Maintenance | migrated |
| Event send/preview | `showEvent()` | Events | migrated |
| Event outcome | `showEventLookup()` | Events | migrated |
| Try flow | `try` action | Events/diagnostics | migrated |
| Protocol probe | `showProbeForm()` | Diagnostics | migrated |
| MCP information | `showMcpInfo()` | Plugins & tools | migrated |
| Guided CLI/jobs | tools actions | Diagnostics/tools | migrated |
| Electron directory/file pickers | preload bridge | Path fields | migrated |
| Token auth/CSP/loopback | server/Electron | unchanged | compat |
| Atomic writes/conflicts | server | unchanged | compat |

The table is updated as each page lands. No row is marked migrated without a corresponding implementation and validation result.
