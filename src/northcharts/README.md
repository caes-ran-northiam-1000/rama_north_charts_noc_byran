# North Charts

A chart editor module (React + TypeScript). Charts are pure functions from data to SVG, so the same
input always gives the same figure, and export (SVG, PNG, PDF) never differs from the screen.

## Layout
- `src/northcharts/artefacts/` chart definitions, registry, axes/scales, statistics, palettes
- `src/northcharts/artefacts/charts/` one renderer per chart family
- `src/northcharts/data/` types, Zod project schema, validation, inference, profiling, transforms, samples and templates, import
- `src/northcharts/editor/` editor UI (inspector, Data Studio, data table, preview, artefact list)
- `src/northcharts/export/` SVG, PNG, PDF and CSV export
- `tools/verify.mjs` verification harness
- `e2e/` Playwright spec (needs the host app)

## Data Studio and supported imports
The original three-panel editor flow is preserved. Its dataset pane now contains **Data table**, **Profile**, and
**Prepare** views. Imports support pasted tabular data, CSV, TSV, text, and JSON arrays of flat objects. JSON
nested objects/arrays are rejected with a clear message; XLSX and remote data connectors are not included.

The profile view reports completeness, missing/duplicate rows, numeric distribution statistics, and common
categorical values. The prepare view supports sorting, duplicate/empty row removal, text trimming, filling
missing cells, and safe arithmetic calculated columns. Transformations are applied through project history.

## Adding a chart
1. Add its ID to `ARTEFACT_TYPE_IDS` in `data/types.ts`.
2. Write `artefacts/charts/<name>.tsx` exporting `render<Name>(input, size)` and `describe<Name>(input)`.
   Return an `<svg>` with `data-artefact`, an accessible title and description (`accessibleChildren`).
3. Add a definition to `artefacts/registry.ts`. Declare `slots` for extra fields, `options` for inspector
   controls, and `allowRepeatedLabels` if repeated labels are meaningful.
4. Add an icon in `editor/ArtefactList.tsx`.
5. Run `node tools/verify.mjs`. It fails if the registry and ID list disagree, and exercises the new chart
   on every edge-case dataset automatically.

## Rules the charts follow
- Never rely on colour alone: legends use different shapes, and values/labels can be switched on.
- Axis ranges come from `niceRange` / `niceExtent` by default; supported numeric-axis charts allow explicit bounds while preserving valid ranges and bar zero baselines.
- Anything shown as a statistic (R², quartiles, bins) is computed in `artefacts/stats.ts` and is also written to the
  statistics CSV, so every number on a figure can be traced.
- No randomness: jitter and layout are deterministic.

## Backend note
Limits are "shared with the API". If the server validates project documents with its own schema, it must be
updated to accept: the new chart IDs, `mapping.measure2/measure3/category2`, and `style.trendline/referenceValue/axisMin/axisMax/showGridlines`.
That code is not part of this archive. The host API must also accept optional `field.dataType`. The project format remains version 1 because all added field/style properties are optional; the
schema now validates that an explicit axis maximum is greater than its minimum.
