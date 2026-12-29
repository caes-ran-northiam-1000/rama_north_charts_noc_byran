# North Charts — next-level expansion plan

This roadmap is grounded in the current module: a local-first React/TypeScript chart workspace with a deterministic SVG renderer, 28 registered chart types, dataset import and preparation, document history, and project JSON/CSV/SVG/PNG/PDF export.

## Delivered in the current upgrade

The standalone entry point, Node/Vite toolchain, installable manifest, app-shell service worker, and browser-local project storage are now part of the repository root. CI also renders every registered chart from its sample dataset twice and checks deterministic SVG output and accessible titles.

1. **Standalone local-first app + project board** — launch NorthCharts without a host shell, install it on supported browsers, reopen its cached app shell offline, see every project chart in a responsive grid, and jump directly into editing any chart.
2. **Automatic dataset insights** — surface missingness, exact duplicate rows, potential IQR outliers, category concentration, and strong pairwise associations with transparent thresholds.
3. **Reliable table sorting** — share one comparator across the table preview and data-preparation actions, keeping blanks consistently at the bottom in either direction.
4. **Stricter delimited-data parsing** — reject malformed quote placement and trailing characters after quoted cells with actionable errors.
5. **More forgiving numeric import** — support common currency prefixes/suffixes, accounting negatives, Unicode minus signs, and decimal/grouping conventions.

## Recommended expansion sequence

6. **Spreadsheet import (XLSX/ODS)** — preserve sheet selection, headers, dates, formulas-as-values, and per-sheet previews without silently discarding formatting-sensitive values.
7. **JSON Lines and nested JSON shaping** — import newline-delimited objects and provide a guided flatten/expand step for nested structures.
8. **Data connectors** — read-only adapters for local files, SQL databases, APIs, and cloud warehouses, with explicit refresh and credential boundaries.
9. **Query and transform workspace** — a visible, reproducible pipeline for filter, group, aggregate, join, pivot, unpivot, and calculated columns.
10. **Pivot tables** — drag-and-drop row, column, value, and aggregation roles with totals and drill-through to source rows.
11. **Date-aware axes** — true chronological scales, time-zone-safe parsing, interval selection, fiscal calendars, and gap-aware aggregation.
12. **Small multiples and faceting** — repeat one chart definition across a category or series while keeping axes and scales comparable.
13. **Linked chart interactions** — brushing, cross-filtering, hover coordination, and selection shared across a board.
14. **Annotations and reference layers** — notes, thresholds, event markers, bands, labels, and uncertainty overlays that remain editable and export cleanly.
15. **Chart composition controls** — board sizing, alignment, spacing, grid layouts, shared legends, and saved view arrangements.
16. **Publication-quality export** — full-project multi-page PDF, SVG board export, transparent PNG, DPI/size controls, and font embedding options.
17. **Chart accessibility review** — contrast checks, keyboard inspection, screen-reader summaries, long-description editing, and export-time accessibility validation.
18. **Style system** — saved themes, semantic colour roles, accessible palette previews, typography controls, and per-project design tokens.
19. **Large-data rendering** — worker-based transforms, progressive previews, sampling strategies, aggregation, and explicit row/point budgets.
20. **Durable local recovery and collaboration** — IndexedDB draft journaling, crash recovery, snapshots/diffs, optional sync, and conflict-aware shared editing.

## Product principles

- Keep source data local by default; connectors must be opt-in and clearly disclose where data goes.
- Make transformations reversible and visible as a pipeline rather than hiding edits in chart configuration.
- Keep charts deterministic: identical data, mapping, and style must produce identical output.
- Explain every automated suggestion with the data and threshold behind it. Never imply correlation is causation.
- Preserve the current three-panel editor, direct manipulation, keyboard access, and calm visual language.
