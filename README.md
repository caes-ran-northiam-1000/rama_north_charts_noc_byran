# NorthCharts

NorthCharts is a standalone, local-first workspace for turning tabular data into clear, carefully composed visualisations. The existing chart engine remains the centre of the application: chart renderers are deterministic React-to-SVG functions, and the same figure is used for preview and export.

## Run the app

Requirements: Node.js 20.19+ or 22.12+.

```sh
npm install
npm run dev
```

Open the local URL printed by Vite (normally `http://127.0.0.1:5173`).

Create a production build with:

```sh
npm run build
npm run preview
```

## Local-first behaviour

Projects and named versions are stored in IndexedDB in this browser profile. On the first upgraded launch, NorthCharts migrates the previous localStorage workspace automatically and retains the legacy copy as a fallback. The standalone app does not require a North1000 host shell or a remote account. Your data is not sent to a NorthCharts service by the standalone workspace.

Use the Projects menu to export a workspace backup containing all projects and named versions, or export a single project JSON. Restore a workspace backup on another browser profile to merge projects without overwriting existing IDs. Browser storage can still be cleared by browser settings, private browsing sessions, profile resets, or device failure; keep backups outside the browser.

The app shell is installable on supported browsers and caches its static assets for offline reopening after the first successful visit. All project editing and chart rendering operate locally. Browser storage availability and quota remain browser-dependent.

## Data and charts

- 28 registered chart types, grouped by analytical purpose.
- CSV, TSV, pasted delimited text, nested JSON (flattened paths), and JSON Lines import.
- Data table, field profiling, data-quality checks, safe calculated columns, reversible preparation, filters, grouped summaries, pivots and dataset joins.
- Deterministic chart recommendations and descriptive dataset insights.
- Multi-chart project board for seeing all project visuals together, with combined SVG, PNG and PDF export.
- Editorial chart subtitles and six reusable colour palettes.
- Project versions, undo/redo, autosave, portable project JSON, and CSV/SVG/PNG/PDF export.

XLSX/ODS workbooks, external data connectors and true multi-page report authoring are not included yet; they are documented in the roadmap.

## Development checks

```sh
npm run typecheck
npm run verify
npm run build
```

The verification script bundles and exercises the real data-import, preparation, profiling, insight, and recommendation modules. The GitHub Actions workflow runs the checks on pushes and pull requests.

## Source layout

- `src/main.tsx` — standalone React entry and error boundary.
- `src/northcharts/` — application workspace, editor, data model, charts, history, and export engine.
- `public/sw.js` — offline app-shell caching only; it does not sync or transmit project data.
- `src/northcharts/ROADMAP.md` — product expansion roadmap and guiding principles.
