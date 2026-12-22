# Design System

## Principles

- Dark-first, low-saturation, high information density.
- Thin borders, restrained shadows and 4–12 px radii.
- No decorative gradients, neon glow, fake charts or oversized KPI cards.
- Real data only; missing values are labelled `未上报` or `不可用`.
- Lucide icons are used for all primary actions.

## Tokens

All colors are CSS Variables in `src/styles/tokens.css`.

| Token | Dark | Light |
| --- | --- | --- |
| Window | `#101114` | `#f7f7f9` |
| Sidebar | `#141519` | `#f0f0f3` |
| Content | `#17181c` | `#fafafa` |
| Surface | `#1b1c21` | `#ffffff` |
| Raised | `#202126` | `#ffffff` |
| Hover | `#23252b` | `#ededf1` |
| Active | `#2d2d40` | `#e7e5fb` |
| Border | `#292b32` | `#e1e1e7` |
| Strong border | `#3a3c47` | `#c9c9d3` |
| Text | `#ededf0` | `#24242a` |
| Secondary text | `#a0a2ae` | `#5f606c` |
| Muted text | `#737582` | `#858693` |
| Brand | `#8583eb` | `#6561d8` |
| Success | `#55b98a` | `#27865f` |
| Warning | `#d9a85d` | `#a86f1d` |
| Danger | `#de6b73` | `#c84c55` |

## Typography

- Sans: Inter → Segoe UI → Microsoft YaHei UI → Microsoft YaHei.
- Mono: Cascadia Code → SFMono-Regular → Consolas.
- Page title: 24 px / 640.
- Section title: 12–15 px / 550–620.
- Body: 11–13 px.
- Metadata: 9–10 px.
- Dense tables use 10–11 px with tabular numeric alignment.

## Spacing and shape

- 4 px base spacing scale: 4, 8, 12, 16, 20, 24, 32, 40.
- Radius: 4, 6, 8, 10, 12 px.
- Controls: 26–34 px high.
- Sidebar: 200–300 px, collapsible to 64 px.
- Detail panel: 320–720 px, resizable.

## Components

- Button: primary, secondary, ghost, danger; sm, md, lg.
- Badge: neutral, purple, green, amber, red, blue.
- Field: label, hint, error, required marker.
- Dialog: native modal dialog with focus containment.
- Panel: flat surface with optional header and flush body.
- Segmented control, switch, empty state, skeleton, inline notice, toast.
- Data displays: metric, run rows, Agent rows, task/run/Agent tables, usage bars.

## Motion

- Default duration: 160 ms.
- Easing: `cubic-bezier(0.22, 1, 0.36, 1)`.
- Page, detail, toast and hover transitions only.
- `prefers-reduced-motion` disables non-essential animation.

## Themes

- Dark, light and system options are stored in `localStorage`.
- System changes are observed with `matchMedia`.
- Light theme is independently tuned, not an inversion.
