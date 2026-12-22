# Visual Review

+
+## Method
+
+- Browser: Microsoft Edge Chromium, headless, Playwright.
+- Round 1 and 2 used the real local Workbench server and real local hub snapshot.
+- Round 3 used the same application with intercepted API fixtures only to inject long Chinese text and paths, plus an intentional offline network condition.
+- Dark theme was the default. Light theme was captured separately.
+- Viewports: 1280×720, 1440×900, 1920×1080, 2560×1440.
+- Display scales: 100%, 125%, 150%.
+- Automated checks recorded `document.documentElement.scrollWidth`, primary-button visibility and viewport containment.
+
+## Round 1 — layout and information architecture
+
+Screenshots: `screenshots/round1/`.
+
+Findings:
+
+1. The initial shell established the correct dark Linear-style direction, but the SSE proxy waited for upstream response headers before sending downstream headers. The sidebar therefore remained in “connecting” even though state loading worked.
+2. The running upstream hub predates the newer `blocked` state field. The Events page assumed the field always existed and raised `Cannot read properties of undefined (reading 'length')`.
+3. The first capture included transitional blank/incorrect editor frames. Repeated inspection confirmed the normal task editor must never show Codex-only fields.
+4. The overview active-run empty state used generic run-history copy.
+
+Changes implemented:
+
+- Flush SSE response headers immediately and destroy/reconnect on upstream failure.
+- Normalize missing state arrays in the API client for older upstream versions.
+- Re-ran all routes after the fixes; final Round 1 browser error list is empty.
+- Added a specific active-run empty state.
+
+## Round 2 — typography, consistency and interaction detail
+
+Screenshots: `screenshots/round2/`.
+
+Findings:
+
+1. Command results were visually flat and group boundaries were unclear.
+2. Settings breadcrumbs duplicated “工作台”.
+3. Page filters were lost when navigating away and back.
+4. The initial bundle contained every page, increasing startup work.
+5. The notification entry did not indicate pending attention.
+
+Changes implemented:
+
+- Added command-palette group headings, clearer active states and keyboard footer.
+- Fixed settings breadcrumb titles.
+- Persisted task, run and inbox filters in `sessionStorage`.
+- Split pages with React `lazy`; initial JS dropped from about 541 kB to about 366 kB before gzip.
+- Added a notification dot and improved empty-state copy.
+- Captured dark and light themes again with no browser errors.
+
+## Round 3 — real data, long text, errors and desktop sizes
+
+Screenshots: `screenshots/round3/`.
+
+Checks:
+
+- 21 screenshots across five core pages, four viewport/scale combinations and one offline state.
+- Long Chinese task names, card text and run summaries were injected through the API boundary for layout stress testing.
+- Offline state intentionally aborted `/api/state` and `/api/stream`.
+
+Findings and changes:
+
+1. Offline state initially showed skeletons while the query retried. State queries now use no automatic retry, and the stream bridge immediately marks the connection offline.
+2. Older hub payloads needed defensive defaults; normalization prevents page-level crashes without inventing data.
+3. Task configuration conflicts now have a line-level diff dialog in addition to “load latest configuration”.
+4. Long text truncates with ellipsis in dense lists and wraps in detail views. No page-level horizontal overflow was detected.
+5. All measured primary buttons remained visible and inside the viewport at every tested size.
+
+Final Round 3 result: 21 screenshots, zero browser errors, `scrollWidth === viewport width` for every captured page.
+
+## Desktop limitation
+
+The browser build was verified with Edge Chromium. A packaged Electron test is included and runs when `WORKBENCH_DESKTOP_EXE` is supplied; native Windows title-bar dragging, maximize/minimize and 125%/150% OS scaling still require the packaged executable check in the build phase.
*** End Patch
