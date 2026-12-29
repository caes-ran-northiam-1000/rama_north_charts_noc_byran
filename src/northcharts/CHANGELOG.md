# North Charts changelog

## noc_5 — Query Lab, durable storage and publishing

### Local-first workspace
- Moved the primary project and version store from localStorage to IndexedDB.
- Added automatic first-open migration from the existing `north1000:northcharts:v1` localStorage record; the legacy copy is not deleted during migration.
- Added full-workspace JSON backup and merge restore, including active projects, trashed projects and named versions. Existing project IDs are skipped rather than overwritten.
- Enforced the shared per-project byte limit before storage writes.

### Query Lab
- Added reusable AND filters (text and numeric comparisons, contains, starts-with, blank checks).
- Added grouped aggregations (sum, average, median, min, max, count).
- Added pivot/cross-tab datasets with bounded category width, suitable for heatmaps.
- Added left and inner equi-joins. Duplicate matches are retained, key fields are validated, and result size/width limits are enforced.
- Query results are created as separate datasets where appropriate; source datasets remain intact and all project edits are undoable.

### Import
- Added JSON Lines / NDJSON import with line-specific parse errors.
- Nested JSON objects are flattened into dotted column paths; arrays remain JSON text to avoid silently dropping structure.
- Existing CSV, TSV and spreadsheet-paste support is preserved.

### Chart authoring and publishing
- Added per-chart subtitles that render in the common SVG header and remain part of the exported SVG/PNG/PDF artwork.
- Added Tol bright and pastel palettes alongside the existing Indigo, Okabe–Ito, Slate and Monochrome palettes.
- Added composed project-board export as a single SVG, high-resolution PNG or vector PDF.

### Verification and compatibility
- Extended the executable verification suite with query operations, nested JSON, JSON Lines and subtitle rendering checks across all registered chart renderers.
- Existing version-1 project documents remain compatible: subtitles are optional and existing palette identifiers retain their meaning.

## noc_4 — Data Studio and intelligent charting

### Preserved editor workflow
- Kept the existing chart list, live SVG preview, Inspector, dataset area, templates, history and version flow.
- Replaced only the dataset area contents with an additive **Data Studio**: Data table, Profile and Prepare tabs.

### Data ingestion and semantics
- Added JSON import for arrays of flat objects; nested objects/arrays are rejected with an actionable message.
- Improved semantic column inference for numbers, dates, booleans and identifiers while retaining category/measure roles.
- Added unique, stable display names for blank or repeated import headers.
- The import preview now displays inferred semantic types.
- Expanded numeric parsing used by data-table editing to recognise common grouped/decimal separators.

### Data Studio
- Added dataset completeness, missing-cell and duplicate-row summaries.
- Added per-column numeric profiles (valid, missing, invalid, min/max, mean, median, quartiles, standard deviation, distinct count) and categorical frequency profiles.
- Added reversible-history data preparation actions: sort, remove duplicate rows, remove fully empty rows, trim/normalise text and fill missing values.
- Added safe arithmetic calculated columns. The parser supports numbers, field references, parentheses and `+ - * / ^`; it never evaluates JavaScript and leaves rows with missing/invalid operands blank.
- Added deterministic, explainable chart recommendations based on field roles and row counts.

### Chart engine
- Added grouped bars, stacked bars (including diverging positive/negative stacks), multi-series lines, violin plots and ECDF.
- Extended the central registry, project schema, chart picker and chart-data CSV summaries.
- Added explicit minimum/maximum numeric axis controls and gridline toggles for supported chart families. Bar-like charts preserve the zero baseline.
- Kept chart renderers deterministic and SVG-based; all new charts include accessible title/description markup.

### Compatibility and scope
- Existing project document format remains version 1: semantic types and axis options are optional additions.
- Backend/API schemas outside this archive must be updated to accept the five new chart IDs and optional `field.dataType` and style keys.
- XLSX import, remote connectors, dashboard composition and multi-page report authoring remain future work; no external dependencies were added for this pass.


## noc_3

### New charts (10 added, 23 total)
| Chart | Family | Fields it uses |
|---|---|---|
| Histogram | Distribution | values |
| Box plot | Distribution | group label, measurements (repeat the label per replicate) |
| Scatter plot | Relationships | X, **Y**; optional fitted line with slope, intercept, R², n |
| Bubble chart | Relationships | X, **Y**, **bubble size** (area-scaled) |
| Heatmap | Relationships | row label, **column label**, value (repeats are averaged) |
| Bullet chart | Metrics | actual, **target**; per-row scales when sizes differ >4x |
| Bar chart with error bars | Uncertainty | value, **± error** |
| Forest plot | Uncertainty | estimate, **± interval**, configurable reference value |
| Dumbbell chart | Comparison | from, **to** |
| Pareto chart | Comparison | value (sorted, with cumulative share and 80% line) |

### Data model
- `ArtefactMapping` now has optional `measure2`, `measure3`, `category2`. Charts declare which they need as
  `slots` on their definition; the inspector, validation and defaults all follow from that.
- `ARTEFACT_TYPE_IDS` in `data/types.ts` is the single list of chart IDs. The type, the Zod schema and the
  harness all derive from it (previously the list was copied in three places).
- Style gained optional `trendline` and `referenceValue`.
- Older project files still load unchanged. `formatVersion` stays 1 because every addition is optional.

### Editor
- Inspector shows the extra fields a chart needs, with chart-specific labels ("X values", "Bubble size", ...),
  a trendline toggle for scatter and a reference value for forest plots.
- Chart pickers are grouped by purpose.
- Switching chart type fills in missing fields from the dataset and keeps earlier choices.
- Validation reports per-cell problems for the extra fields, and no longer warns about repeated labels on
  charts where repetition is the point (box plot, scatter, heatmap, histogram).
- New **Chart data** button exports the exact rows plotted plus a statistics file (regression, quartiles,
  bins, cumulative share, heatmap means) so a figure can be audited.
- Five research templates: dose response, group comparison, effect sizes, progress against targets,
  condition matrix. All data in them is illustrative.

### Fixes
- Histogram: whole-number count ticks, axis titles, last bin edge labelled.
- Template "add to project" copied only `category` and `measure`, which would have dropped new fields.
  It now remaps every mapped field.
- Dataset CSV export is protected against spreadsheet formula injection (`=`, `+`, `-`, `@` prefixes).
- Number formatting for very small and very large values (`0.0004` no longer prints as `0`).

### Verification (`tools/verify.mjs`)
Run `npm i -D esbuild react react-dom zod` then `node tools/verify.mjs`. It bundles the real source and checks:
- every chart renders through validate -> build input -> render across 9 edge-case datasets
  (negatives, constants, 1e9 and 1e-6 magnitudes, single row, 200 rows, hostile labels) and 2 styles;
- output has no `NaN`/`undefined`/`Infinity`, is deterministic, and has an accessible title and description;
- React warnings (for example missing keys) fail the run;
- statistics, axis ranges, binning, mapping defaults, schema acceptance and rejection, templates, and CSV safety.

Last run: 489 checks passed.

## noc_2
- Histogram artefact and `histogramBins()`.
