# North Charts — next-level expansion plan

This roadmap is grounded in the current module: a local-first React/TypeScript chart workspace with a deterministic SVG renderer, 28 registered chart types, dataset import and preparation, document history, and project JSON/CSV/SVG/PNG/PDF export.

## Delivered through the current upgrade

1. **Standalone local-first application** — launch NorthCharts without a host shell, install it on supported browsers and reopen its cached app shell offline.
2. **Project board** — see every project chart in a responsive grid and jump directly into its editor.
3. **Automatic dataset insights** — missingness, duplicates, potential IQR outliers, category concentration and strong pairwise associations with transparent thresholds.
4. **Reliable table sorting and delimited parsing** — stable blank ordering and actionable CSV/TSV quote errors.
5. **International numeric import** — common currency symbols/codes, accounting negatives, Unicode minus signs and decimal/grouping conventions.
6. **IndexedDB and workspace backups** — automatic localStorage migration, all-project/all-version backup, merge restore and per-project size checks.
7. **Query Lab** — filtering, grouped aggregation, pivot datasets, and left/inner joins that preserve source datasets and participate in undo/redo.
8. **Structured JSON import** — JSON Lines / NDJSON and dotted-column flattening for nested objects, with arrays retained as JSON text.
9. **Editorial chart styling and publishing** — per-chart subtitles, Tol bright and pastel palettes, and combined project-board SVG/PNG/PDF exports.

The app's verification suite now runs the data pipeline and renders all 28 registered chart types from sample data, checking deterministic SVG output, accessibility titles and invalid numeric strings.

## Recommended next development sequence

10. **Spreadsheet import (XLSX/ODS)** — sheet selection, header/date preservation, formula values and per-sheet previews.
11. **Data connectors** — opt-in read-only adapters for local files, SQL databases, REST APIs and warehouses with explicit credential boundaries.
12. **Reproducible transform pipelines** — saved multi-step operations, unpivot, column selection/renaming, aggregation history and replay.
13. **Full pivot tables** — drag-and-drop rows, columns, measures, totals and drill-through to source records.
14. **Date-aware axes** — true chronological scales, time-zone-safe parsing, fiscal calendars and gap-aware aggregation.
15. **Small multiples and faceting** — repeat chart definitions by category or series while keeping scales comparable.
16. **Linked chart interactions** — brushing, cross-filtering, coordinated hover and shared selections.
17. **Annotations and reference layers** — notes, thresholds, event markers, bands, labels and uncertainty overlays.
18. **Report composition** — saved board layouts, resizable panels, grid positioning, shared legends and multi-page report export.
19. **Accessibility and design systems** — contrast review, keyboard chart inspection, long descriptions, saved themes, semantic colours and typography controls.
20. **Large-data performance and recovery** — worker-based transforms, progressive rendering, sampling, crash recovery, snapshots/diffs and optional conflict-aware sync.

## Product principles

- Keep source data local by default; connectors must be opt-in and clearly disclose where data goes.
- Make transformations reversible and visible as a pipeline rather than hiding edits in chart configuration.
- Keep charts deterministic: identical data, mapping, and style must produce identical output.
- Explain every automated suggestion with the data and threshold behind it. Never imply correlation is causation.
- Preserve the current three-panel editor, direct manipulation, keyboard access, and calm visual language.
