# NorthCharts — Next Update Plan

> **Planning baseline:** branch `1000`  
> **Audited commit:** `5e26cc101e29c68e5ae4ad670dce87d280e12205`  
> **Audit date:** 30 December 2026  
> **Purpose:** A code-aware plan for the next substantial NorthCharts update. This document describes proposed work; items below are not implemented unless explicitly marked as current behaviour.

---

## 1. Direction

NorthCharts should evolve from a capable local chart editor into a dependable local-first analytical and publishing workspace. The next stage should not be a collection of unrelated features. It should make the full journey—from bringing data in, understanding it, preparing it, visualising it, composing a report and preserving the work—more coherent and reproducible.

The guiding idea is:

**Import once → understand the data → build a visible preparation pipeline → create and connect visualisations → compose a report → export and preserve the complete work.**

Keep the existing identity: a calm, compact three-panel editor; direct manipulation; deterministic SVG charts; explicit data transformations; local-first storage; and a minimal interface that reveals complexity progressively. More functionality should not mean more clutter.

### Product principles to preserve

1. **Local-first by default.** Data stays in the browser unless the user explicitly chooses a connector or external destination. Any operation that transmits data must disclose what is sent and where it goes.
2. **Source data remains recoverable.** Preparation steps should be visible, ordered, reversible and replayable. Avoid silent destructive transformations.
3. **Reproducible output.** The same dataset, transformation recipe, chart mapping and style should produce the same result.
4. **Explain analytical behaviour.** Recommendations, detected anomalies, joins, date conversions and inferred types should explain their assumptions and limitations.
5. **Progressive complexity.** Common tasks remain easy. Advanced controls appear when requested rather than occupying every screen.
6. **Compatibility is a feature.** Existing projects and backups must continue to open through explicit, tested migrations.
7. **Accessible by construction.** Keyboard use, screen-reader descriptions, contrast, readable labels and export accessibility are part of each feature—not a later polish pass.

---

## 2. What branch 1000 already provides

The following capabilities are present in the audited branch and should be treated as the starting point, not repeated as new work.

### Workspace and persistence

- Standalone React/TypeScript application with an installable app shell.
- Primary project and version persistence in IndexedDB, with first-open migration from the previous localStorage record and a retained legacy copy.
- Per-project document validation and byte limits.
- Project creation, duplication, rename, trash and restore.
- Undo/redo, autosave, named versions, revision checks and an explicit conflict/reload path.
- Per-project JSON export/import and full-workspace backup/merge restore, including trashed projects and named versions.
- The service worker caches the application shell and static assets for offline reopening; it does not provide cloud sync or remote data storage.

### Data and preparation

- CSV, TSV, pasted delimited text, JSON arrays, nested-object flattening and JSON Lines / NDJSON import.
- Import preview, inferred field roles/types and actionable parser errors.
- Data table editing, column profiles, completeness/duplicate checks and dataset insights.
- Sorting, duplicate and empty-row removal, text trimming, missing-value filling and safe arithmetic calculated columns.
- Query Lab filtering, grouped summaries, pivots and dataset joins.
- Query outputs can be created as additional datasets; source datasets are retained for derived queries, and edits use project history.

### Charts and publishing

- 28 registered chart types using a central chart registry and deterministic React-to-SVG renderers.
- A shared chart model for field mappings, titles, optional subtitles, palettes, legends, values and supported chart-specific options.
- Six palettes: Indigo, Okabe–Ito, Slate, Monochrome, Tol bright and Pastel.
- A live chart preview, chart Inspector, chart list and read-only project board.
- CSV export, chart-data/statistics export, project JSON, chart SVG/PNG/PDF and combined board SVG/PNG/PDF export.
- Board export currently arranges charts into a fixed grid; it is not yet a saved, freely composed, multi-page report.

### Verification

The verification script exercises import, profiling, insights, recommendations, preparation, Query Lab operations and all 28 chart renderers. It checks deterministic SVG output, accessible SVG titles and invalid output values. TypeScript checking and a production build are also part of CI.

The current checks do not amount to full browser end-to-end coverage of IndexedDB, file-picker flows, offline reopening, backup restoration, multi-tab conflicts or visual export behaviour. That should be closed early in the next update.

---

## 3. Highest-priority findings from the current implementation

These are concrete opportunities visible in the current code, and should influence the order of work.

| Current implementation | Refinement opportunity |
|---|---|
| IndexedDB database version 1 stores the complete workspace under one object-store key. | Partition projects, versions and recovery data so one project save does not read and rewrite the entire workspace. |
| The current history engine retains up to 200 whole-document snapshots. | Measure memory usage and introduce byte-aware history, patches or checkpoints for larger projects. |
| Project saves use a revision check and expose a conflict/reload flow. | Add cross-tab change notifications, a useful comparison/recovery path and safer conflict choices. |
| Workspace backup restore merges by skipping existing project IDs. | Add a preflight preview, integrity report and optional ID remapping for intentional duplicate imports. |
| Field inference recognises dates, but cell values are still strings, numbers or null. | Define canonical date semantics, parsing rules and timezone behaviour before implementing date axes or workbook import. |
| Query Lab's filter function accepts multiple AND conditions, but its current UI presents one condition at a time. | Build a visible multi-condition filter builder with row-count previews and grouped AND/OR logic. |
| Grouping uses one category and one measure; pivot uses two categories and one measure. | Expand summaries and pivot tables to multiple dimensions, measures, totals and drill-through. |
| Joins are single-key left or inner joins. | Add join diagnostics, cardinality previews, key normalization and additional join types. |
| The project board is generated from the chart list and uses a fixed export grid. | Persist layout and add a true report composer with sections, page layouts and multi-page output. |
| The current verification script is primarily a Node/esbuild/React server-rendering harness. | Add browser tests for the real application flows and browser APIs. |
| The root README describes the latest import and Query Lab behaviour, but the nested NorthCharts README still describes an older state. | Reconcile documentation so there is one accurate source of truth. |

---

## 4. Proposed development roadmap

The phases below are ordered by dependency and value. The phase labels are planning milestones, not existing release identifiers.

### Phase 0 — Reliability, recovery and flow closure

**Priority: Critical. Do this before adding large new data features.**

#### 0.1 Browser end-to-end verification

Add a browser automation suite and run it in CI. Cover the actual standalone application rather than only testing exported functions.

Required journeys:

- First launch, starter project creation and template application.
- Import CSV, TSV, JSON and JSONL; preview errors and warnings; create a dataset.
- Edit a cell, rename a field where supported, add a chart and change chart mappings/styles.
- Apply a preparation transform, undo it, redo it and verify the saved result after reload.
- Save a named version, make further edits and restore the earlier version.
- Export a project, export a workspace backup, restore it into a clean browser profile and verify project/version counts.
- Import a backup with collisions and malformed data; confirm existing projects are not overwritten.
- Exercise trash/restore and project switching while edits are unsaved.
- Open two tabs for the same project and exercise the conflict path.
- Reopen the application offline after a successful connected visit.
- Export SVG, PNG and PDF and check that files are created with valid dimensions and expected content.

Keep the existing fast data/render verification. Browser tests should complement it, not replace it.

#### 0.2 Storage health and recovery

- Add a storage diagnostics panel: IndexedDB availability, approximate usage/quota where supported, last successful save, legacy migration state and backup status.
- Handle quota errors with clear recovery guidance and a direct backup action.
- Distinguish “IndexedDB unavailable” from “IndexedDB exists but data could not be read.” Do not silently fall back to a potentially older localStorage copy after an IndexedDB read failure without telling the user.
- Add an explicit recovery path for interrupted migrations and corrupted workspace records.
- Keep backups user-controlled; never silently delete old versions or project data to make room.
- Add optional recovery snapshots at meaningful milestones, with a clear retention policy and a way to inspect or discard them.

#### 0.3 Multi-tab and conflict refinement

The current revision check correctly prevents a stale tab from silently overwriting a newer revision. Improve the experience around that protection:

- Broadcast project revision changes across tabs using BroadcastChannel, with a storage-event fallback where appropriate.
- Show which project changed and whether the current tab has unsaved local edits.
- Offer clear choices: compare, export local changes, reload latest, or save a separate copy.
- Never auto-merge two edited project documents without a deterministic conflict policy.
- Add tests for simultaneous saves, closing a tab during autosave and restoring a version while another tab is open.

#### 0.4 Backup import preflight

Before importing a workspace backup, show a summary of projects, versions, trashed projects, total estimated size, invalid items and ID collisions. Offer a safe merge preview. Consider an explicit “import as copies” mode that remaps project, dataset, field, record, artefact and version IDs consistently. Existing projects must remain untouched unless the user explicitly chooses an overwrite workflow.

#### 0.5 Documentation and repository housekeeping

- Update the nested NorthCharts README to match current nested JSON, JSONL, Query Lab, IndexedDB and board-export behaviour.
- Keep the root README as the primary product overview and link to the detailed roadmap.
- Document which API/storage implementation is active in the standalone build.
- Add a concise architecture note describing the data model, chart registry, history, storage and export boundaries.
- Remove or investigate unused/stale files and old references only after confirming they are not consumed by the host integration.

**Acceptance gate:** the existing data verification, all chart renderer checks, typecheck, production build and the new browser journeys pass. No existing project or backup fixture is lost during migration tests.

---

### Phase 1 — Import workspace and temporal data foundation

**Priority: Very high. This unlocks spreadsheets, time-series analysis and reliable date axes.**

#### 1.1 Spreadsheet import: XLSX and ODS

Add a staged import flow rather than treating a workbook as a single opaque file.

- Accept XLSX and ODS workbooks.
- Show workbook sheet names and allow the user to select one or several sheets.
- Preview headers, representative rows, row/column counts and inferred field types before committing.
- Detect header rows and allow the user to change the header-row choice.
- Handle blank rows, merged cells, duplicate headers, formula cells, cached formula results, date serials, hidden sheets and common cell errors transparently.
- Let the user choose whether separate sheets become separate datasets or are combined when their schemas are compatible.
- Preserve workbook and sheet names as source metadata.
- Never execute macros or workbook scripts.
- Report unsupported features and conversion losses instead of silently discarding information.

Add workbook export later, after the import model is stable. Export should support one worksheet per dataset, safe sheet names and a clear statement of which formulas or formatting are not preserved.

#### 1.2 Date and time semantics

Date fields are already part of the inferred data-type vocabulary, but the current cell model does not yet define a robust temporal contract. Establish that contract before building time-aware charts.

- Define canonical date-only and timestamp representations.
- Distinguish a calendar date from an instant in time.
- Define timezone handling for imported timestamps and display formatting.
- Avoid parsing ambiguous values such as 03/04/2026 without an explicit locale or user choice.
- Support common ISO formats, workbook date serials and user-selected date formats.
- Preserve the original imported value or import metadata where useful for auditability.
- Add explicit date filters: before, after, between, relative period and is empty.
- Add time grouping: day, week, month, quarter, year and fiscal period.
- Handle missing dates, invalid dates, duplicate time buckets and daylight-saving transitions.

#### 1.3 Import wizard flow refinement

Use a clear sequence:

**Choose source → detect format → choose sheet/delimiter/header → review inferred types → correct field settings → inspect preview and warnings → create dataset.**

Allow users to override inferred type, role, date format, decimal/grouping convention and identifier treatment before import. Provide a final summary of accepted rows, skipped rows, blank values and warnings. Keep a fast path for clean CSV/TSV imports.

**Acceptance gate:** representative CSV, TSV, JSON, JSONL, XLSX and ODS fixtures import deterministically. Date parsing tests include ambiguous dates, timezones, serial dates, invalid values and daylight-saving boundaries.

---

### Phase 2 — Reproducible transformation pipelines

**Priority: Very high. This should become the central data-preparation model.**

The existing transformation functions are useful and should remain the computational foundation. Expand them into a user-visible, replayable pipeline rather than scattering more one-off buttons across Data Studio.

#### 2.1 First-class pipeline model

A pipeline should contain an ordered list of typed steps, each with stable IDs, operation names, parameters, input/output schema information and validation results.

Capabilities:

- Add, edit, reorder, disable and remove steps.
- Preview the result of the selected step and the final output.
- Undo/redo individual step changes.
- Duplicate a pipeline and save reusable recipes.
- Show how many rows and columns each step adds, removes or changes.
- Preserve the source dataset and clearly mark derived outputs.
- Replay the pipeline against refreshed source data and report when a step no longer applies.
- Store enough provenance to explain where a derived dataset came from.

Do not store arbitrary executable code as a pipeline step. Keep operations declarative and validated.

#### 2.2 Expand transformation operations

Add operations in a predictable sequence:

**Column operations**
- Select, hide, rename and reorder columns.
- Change semantic type and role with preview.
- Split a column by delimiter; combine columns.
- Extract text, standardise case and normalise whitespace.
- Replace values and map categories.
- Parse dates and numbers using explicit formats.
- Create conditional columns and reusable calculated columns.
- Support safe date arithmetic and a limited, documented formula library.

**Row operations**
- Multi-condition filters with nested AND/OR groups.
- Sort by multiple columns.
- Keep top/bottom N rows.
- Remove duplicates by selected key columns.
- Keep first/last duplicate by a selected sort order.
- Remove rows by missingness rules.
- Sample rows deterministically with a recorded seed.

**Analytical operations**
- Group by multiple categorical fields.
- Aggregate multiple measures in one pass.
- Add count, count distinct, sum, mean, median, min, max, standard deviation, variance and selected percentiles.
- Support weighted averages where a weight field is defined.
- Unpivot wide data into tidy long form.
- Add window operations such as rank, running total, percentage of total and moving average once the ordering and missing-value semantics are defined.

Every operation must declare its input requirements, output schema and behaviour for nulls, invalid values and duplicate keys.

#### 2.3 Query Lab flow

Replace the current single-condition filter interaction with a small query builder:

1. Add a condition.
2. Choose its field and operator.
3. Enter a typed value or select a value from the profile.
4. Add another condition or group.
5. Choose AND/OR for groups.
6. See matching and excluded row counts.
7. Preview the first rows and the resulting schema.
8. Apply to the current dataset or create a new derived dataset.

Show a compact step summary after applying. Destructive edits should remain undoable; derived queries should preserve source data.

#### 2.4 Join diagnostics

Before creating a join, show:

- Distinct key counts on both sides.
- Unmatched keys on each side.
- Duplicate-key counts and expected one-to-one, one-to-many or many-to-many behaviour.
- Estimated output row count.
- Fields that will be renamed because of collisions.
- Null-key behaviour and type-normalization assumptions.

Add right, full, semi and anti joins after the preview and cardinality checks are in place. Keep left and inner joins as the common defaults. Provide a way to inspect source rows behind a joined result.

**Acceptance gate:** pipelines replay to identical outputs; transformations never mutate their source; all operations have null/duplicate/empty edge-case tests; undo/redo restores both data and pipeline state.

---

### Phase 3 — Full pivot tables and analytical summaries

**Priority: High. Build on the pipeline engine rather than creating a separate calculation system.**

The current pivot is a useful matrix-producing operation. Expand it into a dedicated pivot-table workspace.

- Drag or select fields for rows, columns, values and filters.
- Allow several row and column dimensions.
- Allow multiple measures and different aggregations per measure.
- Add row totals, column totals and grand totals.
- Support sorting by label or measure, top-N grouping and an “Other” bucket.
- Display missing combinations as blank, zero or a configurable value.
- Expand and collapse hierarchical categories.
- Drill through from a pivot cell to the source records that contributed to it.
- Convert a pivot result into a normal derived dataset for charting.
- Offer a small set of sensible pivot layouts for common questions.

The interface should use familiar field wells and a live preview, while keeping the underlying calculation model independent of the UI.

**Acceptance gate:** pivot results match known fixtures, totals reconcile to source data, drill-through returns the correct source rows and large-cardinality pivots fail gracefully with an explanation.

---

### Phase 4 — Chart authoring, date axes and coordinated analysis

**Priority: High. Improve analytical depth before adding chart types indiscriminately.**

#### 4.1 Date-aware and numeric axes

- Add chronological scales with appropriate ticks and labels.
- Add date range controls, time-zone-aware display and fiscal calendars.
- Support day/week/month/quarter/year aggregation.
- Represent missing periods honestly; do not silently connect gaps as if observations existed.
- Add explicit number formatting: decimal precision, thousands separators, currency, percentage, compact units and custom suffixes.
- Add log scales only where the data domain supports them and explain how zero/negative values are handled.
- Improve label collision, long category labels, tick density and axis titles.

#### 4.2 Richer chart mapping

The current mapping model supports category, measure and optional secondary fields. Extend it deliberately to support reusable series and interaction semantics:

- Series/group field for multi-series charts.
- Colour, size, shape and tooltip fields where appropriate.
- Optional facet field for small multiples.
- Explicit sort order and category order.
- Chart-specific field validation and guided mapping.
- Reusable mapping presets for common chart families.

Keep the registry pattern: adding a chart should still be a focused change to its type, renderer, registry definition, icon and verification fixtures.

#### 4.3 Small multiples and faceting

- Repeat a chart by a categorical field.
- Offer shared or independent scales, with shared scales as the safe comparison default.
- Keep axes, titles and legends aligned.
- Allow limits on the number of facets and group the remainder into “Other” when requested.
- Export the complete facet layout as one coherent figure.

#### 4.4 Linked chart interactions

Move beyond static board cards with coordinated selections:

- Select a category in one chart and highlight it in related charts.
- Cross-filter other charts on the same project board.
- Brush a range on a supported chart to filter a linked view.
- Coordinate hover tooltips and selected records.
- Provide clear reset/clear-selection controls.
- Make interaction state distinct from saved chart configuration unless the user explicitly saves it.

Use a small shared interaction model rather than independent bespoke handlers inside every chart renderer.

#### 4.5 Annotation and reference layers

- Add text callouts, event markers and labels.
- Add reference lines, bands, targets and thresholds.
- Support uncertainty intervals and confidence bands when the underlying data or calculation provides them.
- Keep annotations attached to data coordinates where appropriate, not only fixed screen positions.
- Include annotation content in SVG/PDF exports and accessible descriptions.

#### 4.6 Insight and recommendation refinement

The current data insights are rule-based and transparent. Expand them without turning NorthCharts into an opaque AI system:

- Show the rule, threshold and fields behind each insight.
- Add date coverage, seasonality checks, distribution skew, data-type anomalies and suspicious category changes.
- Improve correlation diagnostics for missingness and sample size.
- Label association as association; do not imply causation.
- Explain why a chart was recommended and when it is not appropriate.
- Let users dismiss or pin an insight, without changing the underlying dataset.

#### 4.7 Additional chart types: a selective queue

Add chart types only where they address a real analytical gap and can be supported by the current deterministic renderer and validation model. Candidates worth evaluating include:

- Calendar heatmap for daily activity.
- Slope chart for before/after comparisons.
- Sankey or flow diagram for transitions between stages.
- Ridgeline or density views for distribution comparisons.
- A more explicit timeline/event chart.

Each candidate should include a clear use case, required field slots, limitations, accessibility description and export verification. Avoid expanding the chart count merely for its own sake.

**Acceptance gate:** each new interaction works with keyboard controls, exports remain deterministic, date scales handle gaps/timezones, and coordinated selections do not alter saved source data.

---

### Phase 5 — Project board and report composer

**Priority: High. This is the natural next step from the current board export.**

The existing board is an overview generated from the chart list. Make it a document the user can intentionally compose and preserve.

#### 5.1 Saved board layouts

- Drag, resize and reorder chart cards.
- Add section headings, explanatory text, dividers and notes.
- Choose grid density and card aspect ratio.
- Align edges and spacing with snap-to-grid.
- Support saved board layouts independently from chart data/mappings.
- Add board-level theme and typography defaults.
- Support shared legends and consistent chart sizing.
- Allow a board to include only selected charts rather than every artefact.

#### 5.2 Report composition

Introduce a report document model built from reusable blocks:

- Title and subtitle blocks.
- Text and section headings.
- Chart blocks linked to existing chart artefacts.
- Data tables and summary/KPI blocks.
- Notes, callouts and source/provenance information.
- Page breaks, headers, footers and page numbers.
- Optional table of contents for longer reports.

A report should reference existing datasets and chart definitions; it should not create hidden copies of chart logic.

#### 5.3 Multi-page publishing

- Page presets: A4, Letter, landscape and portrait, plus custom dimensions.
- Print preview with page boundaries and overflow warnings.
- Multi-page vector PDF export.
- SVG export for individual visual elements and supported board layouts.
- PNG export at explicit resolution and scale.
- Predictable text wrapping, font fallback and page-break behaviour.
- Export metadata: title, author when supplied, creation date and source notes.
- Accessibility structure and descriptive text for exported figures.

The current PDF path produces a one-page PDF from one SVG. Multi-page report export should be a separate composition layer rather than stretching one enormous SVG into a single page.

**Acceptance gate:** report layouts survive save/reload, print preview matches PDF output, no chart is silently clipped, and multi-page fixtures are visually inspected.

---

### Phase 6 — Local-first storage and large-data performance

**Priority: High before encouraging large workbooks or many projects.**

#### 6.1 IndexedDB schema evolution

The current adapter stores all projects and versions in one workspace value. Move toward separate stores, for example:

- Project metadata and summaries.
- Project documents or dataset payloads.
- Named versions.
- Recovery snapshots.
- Saved transformation recipes.
- Report/layout documents.

Use transactions for related updates and load project details only when opened. Keep workspace listing lightweight. Use a versioned database migration path and test upgrades from the existing database version 1.

Do not make this migration by deleting the old store first. Verify the new representation, retain a recovery path, and only retire legacy data after an explicit successful migration.

#### 6.2 History and document memory

- Measure the cost of 200 full project snapshots on large documents.
- Introduce a byte-aware history budget.
- Consider structural patches for common edits and periodic full checkpoints.
- Keep undo/redo deterministic and test restoring across dataset, chart and report changes.
- Ensure history can be cleared or compacted without changing the saved document.

#### 6.3 Data table and transform performance

- Virtualize the data table for large row counts.
- Move expensive profiling, imports and transformations into Web Workers.
- Add progressive previews and progress/cancel controls.
- Use chunked parsing for large CSV/JSONL files.
- Avoid recomputing all profiles and insights after unrelated chart-style edits.
- Cache derived profiles using stable dataset revisions/hashes.
- Add deterministic sampling for chart previews where full rendering is too costly, with an explicit “sampled preview” label.
- Keep full-resolution export based on the complete selected dataset unless the user chooses sampling.

#### 6.4 Performance and quota budgets

Define measured targets for startup, project open, save, profile calculation, transform preview and SVG export on representative small, medium and large datasets. Report actual limits to the user; do not silently truncate imported data. Add memory and storage-quota tests where the browser makes them measurable.

**Acceptance gate:** large projects open and save without repeatedly serializing unrelated projects; expensive operations do not freeze the editor; quota and cancellation failures leave the last valid saved project intact.

---

### Phase 7 — Explicit data connectors

**Priority: Medium. Begin only after the local import and pipeline model is stable.**

Connectors should be opt-in adapters, not a change to the local-first default.

#### Suggested connector sequence

1. **Local file refresh:** re-import a selected file and compare it with the existing dataset.
2. **Local database:** read-only SQLite, followed by DuckDB or another embedded analytical source if it fits the application footprint.
3. **REST API:** configurable URL, headers, pagination, response mapping and rate-limit behaviour.
4. **Remote SQL:** read-only PostgreSQL or other database adapters with explicit credential handling.
5. **Warehouse adapters:** only when there is a concrete use case and a safe query/cost model.

#### Connector architecture

- A connector registry with a common contract: configure, test, inspect schema, preview, fetch and refresh.
- Explicit read-only defaults.
- Parameterized queries; never build SQL by concatenating user values.
- Credential storage separated from project documents and excluded from exported project/backup files.
- Clear disclosure before any data leaves the device.
- Refresh history, snapshot timestamps and source provenance.
- Safe pagination, retry, cancellation and rate-limit handling.
- No silent background synchronization.
- A visible “local snapshot” of imported connector data so projects can remain usable offline.

A connector should create or refresh a dataset snapshot first. Chart renderers should not fetch remote data directly.

**Acceptance gate:** credentials never appear in project JSON or backups; read-only behaviour is tested; network transmission is explicit; a disconnected source does not prevent opening an existing project snapshot.

---

### Phase 8 — Accessibility, design system and everyday workflow polish

**Priority: Continuous across all phases.**

- Audit keyboard navigation across the toolbar, artefact list, data table, Query Lab, Inspector, dialogs and report composer.
- Add focus management and escape-key behaviour to dialogs and drawers.
- Add keyboard-accessible chart inspection and linked selection.
- Improve screen-reader descriptions for charts, tables, insights and import warnings.
- Review contrast across all six palettes, including semantic warning/success states.
- Add saved workspace themes and controlled typography/spacing options without multiplying arbitrary style settings.
- Respect reduced-motion preferences.
- Improve empty states, loading states, save/conflict/offline states and destructive-action confirmation.
- Add a command palette for frequent actions only after the basic navigation hierarchy is stable.
- Provide contextual help for unfamiliar analytical operations.

The three-panel editor should remain the default working surface. Prefer contextual panels and progressive disclosure over adding permanent sidebars.

---

## 5. Recommended user-flow refinements

These refinements make the existing features work together. They should be designed as complete journeys, not isolated screens.

### Flow A — From a new project to a first chart

1. Create a blank project or choose a clearly described template.
2. Import or paste data.
3. Review the import preview and correct inferred field types where necessary.
4. Land in Data Studio's Profile view with a clear summary of rows, columns, missing values and notable issues.
5. Review chart recommendations with a short explanation of each recommendation.
6. Choose a chart and open a focused mapping step.
7. Show a valid live preview as soon as the required fields are mapped.
8. Return to the normal Inspector for title, subtitle, palette, labels and chart-specific controls.

**Refinement:** reduce the gap between importing data and seeing a meaningful first chart. Do not force the user to understand every chart mapping option before getting a valid preview.

### Flow B — Clean and prepare data

1. Show data quality findings with links to the affected field or rows.
2. Let the user choose a suggested repair or open the transformation pipeline.
3. Preview the impact before applying a step.
4. Record the step with a readable name and row/column impact.
5. Allow editing, disabling, reordering and undoing steps.
6. Let the user create a derived dataset or intentionally replace the current working dataset.
7. Keep the original source and provenance visible.

**Refinement:** a user should always be able to answer “What changed?”, “Why did it change?” and “Can I get the original back?”

### Flow C — Query and combine datasets

1. Choose the source dataset.
2. Build filters with visible AND/OR groups.
3. Preview matched rows and the resulting schema.
4. Choose whether to apply or create a derived dataset.
5. For joins, inspect key quality and estimated row multiplication.
6. Confirm the join and inspect unmatched records.
7. Name the result and retain its source lineage.

**Refinement:** move from “run an operation and hope the output is right” to “inspect the effect, then commit it.”

### Flow D — Build and refine visualisations

1. Select a dataset or begin from a recommendation.
2. Choose a chart family based on the analytical question.
3. Map required fields using a guided form.
4. Validate the mapping and explain missing or incompatible fields.
5. Edit the chart with immediate feedback.
6. Save useful chart configurations as reusable presets.
7. Add annotations and reference layers when they clarify the message.

**Refinement:** make chart validity and analytical suitability visible, without interrupting the live-preview workflow.

### Flow E — Coordinate charts and compose a report

1. Add charts to a board intentionally.
2. Arrange and size them.
3. Add section titles and concise narrative blocks.
4. Apply shared filters or selections where appropriate.
5. Preview the board at screen and print sizes.
6. Move to report composition when multiple pages or explanatory content are needed.
7. Export and reopen the exported files to validate them.

**Refinement:** separate the idea of a project board (an overview) from a report (a composed, paginated document).

### Flow F — Save, restore and move work safely

1. Keep save status visible and understandable.
2. Warn before project switches, restore operations or navigation when unsaved work exists.
3. Make backup creation easy to find.
4. Preview backup contents before restore.
5. Explain skipped IDs, remapped copies and invalid documents.
6. Verify the restored project and versions before reporting success.
7. Provide a recovery path when browser storage is unavailable or full.

**Refinement:** storage should feel dependable without pretending browser storage is invulnerable. Encourage portable backups in a calm, contextual way.

---

## 6. Architecture and compatibility rules for the next implementation

These rules keep the next update cohesive with the existing codebase.

### Keep the chart engine independent

- Continue to use pure render functions that receive validated render input and dimensions.
- Keep chart-specific logic in the chart renderer, shared geometry/statistics in the existing shared modules, and feature metadata in the central registry.
- Do not place import, network or storage calls inside chart renderers.
- Every new chart must have valid sample data, mapping validation, a descriptive SVG title/description and deterministic output tests.

### Keep transformations independent from UI

- Implement operations as typed functions over datasets.
- Make Query Lab and pipeline UI call the same operation layer.
- Define null, invalid value, duplicate and ordering behaviour for every new operation.
- Never mutate the input dataset.
- Add provenance at the pipeline/document layer rather than hiding it in a UI component.

### Introduce explicit migrations before changing persistent shapes

The project format is currently version 1, and the IndexedDB database is currently version 1. New persisted concepts—pipeline recipes, date metadata, themes, report blocks, saved board layouts or connector references—need an explicit schema and migration design.

- Do not silently change the meaning of an existing field.
- Provide migration fixtures for existing version-1 projects and backups.
- Preserve old chart IDs and palette identifiers.
- Decide whether a new field is optional and backward-compatible or whether the project format must be incremented.
- Keep workspace-backup versioning independent from project-document versioning.
- Validate imported documents before writing them to storage.

### Keep connector secrets outside portable documents

Project and workspace backups may include connector definitions and non-secret configuration, but must not include raw credentials, access tokens or private headers. A restored project should explain that a connection needs to be re-authorised.

### Keep performance work measurable

Before changing storage or moving transforms to workers, record baseline timings and representative project sizes. A performance change should demonstrate an improvement without changing numerical results.

---

## 7. Suggested milestone sequence

| Milestone | Main deliverable | Why this order |
|---|---|---|
| **NOC-6 — Reliability and workflow closure** | Browser E2E tests, storage diagnostics/recovery, multi-tab communication, backup preflight, documentation cleanup. | Protects existing work before expanding the model. |
| **NOC-7 — Import and time foundations** | XLSX/ODS import wizard, date parsing contract, temporal field semantics and fixtures. | Unlocks the next generation of real-world datasets and time-series charts. |
| **NOC-8 — Transformation pipelines** | Saved/replayable steps, multi-condition filters, richer aggregations, join diagnostics and unpivot. | Makes data preparation reproducible and consistent. |
| **NOC-9 — Pivot and analytical workspace** | Full pivot table UI, totals, drill-through and multiple measures/dimensions. | Builds on the pipeline engine and improves exploratory analysis. |
| **NOC-10 — Chart intelligence and interaction** | Date axes, richer mappings, small multiples, linked selection, annotations and accessibility improvements. | Turns independent charts into a coordinated analytical surface. |
| **NOC-11 — Board and report composer** | Saved board layouts, narrative blocks, page composition and multi-page PDF. | Builds a publishing workflow on stable chart and data models. |
| **NOC-12 — Scale and connector platform** | Partitioned persistence, worker-based processing, large-data performance, then opt-in connectors. | Adds complexity only after local workflows and data contracts are reliable. |

The milestones can be split into smaller pull requests. Do not force an entire milestone into one oversized implementation commit.

---

## 8. Minimum quality gate for every milestone

A feature is not complete when its UI appears. It is complete when all applicable checks below pass:

- **Correctness:** pure data functions have deterministic tests and edge cases.
- **Compatibility:** existing project and backup fixtures still load, or a migration is provided.
- **Safety:** invalid input, missing fields, quota errors and cancelled operations do not corrupt saved work.
- **Undo/recovery:** edits participate correctly in history or have a documented non-destructive model.
- **Performance:** representative small, medium and large inputs are measured.
- **Accessibility:** keyboard path, focus behaviour, labels and screen-reader output are reviewed.
- **Export:** supported output formats contain the same content as the on-screen result and do not clip or lose key information.
- **Browser verification:** real browser tests cover important user journeys and browser APIs.
- **Documentation:** root and module documentation reflect the delivered behaviour; roadmap status is updated only after implementation and verification.
- **Local-first integrity:** no unexpected network request or remote dependency is introduced into the default workflow.

---

## 9. What not to do next

To protect the project's identity and avoid avoidable rewrites:

- Do not add many chart types before improving date handling, series mapping, facets and interactions.
- Do not build a second transformation engine just for pipelines or pivot tables.
- Do not make remote connectors the default data path.
- Do not store credentials in project documents or backups.
- Do not silently replace source datasets when a derived dataset is safer.
- Do not make the board a complex freeform canvas before saved layout and export rules are defined.
- Do not increase history depth without measuring the memory cost of whole-document snapshots.
- Do not change project or backup versions without migration tests.
- Do not call a feature complete based only on TypeScript compilation or a successful production build.
- Do not let settings, badges, panels and controls overwhelm the current compact editor.

---

## 10. Recommended starting scope

The best immediate next implementation is **NOC-6: Reliability and workflow closure**, with a small amount of import-flow design work prepared in parallel.

Start with these tasks:

1. Add browser-level tests for import, edit, autosave, reload, version restore, backup/restore, project switching and offline reopening.
2. Add storage diagnostics and explicit IndexedDB read/quota recovery states.
3. Add cross-tab project-change notifications and safer conflict choices.
4. Add backup import preflight and robust collision handling.
5. Reconcile the nested README, root README and roadmap.
6. Write the temporal-data contract before selecting and implementing XLSX/ODS parsing.

This sequence makes the next feature wave safer and prevents spreadsheet, pipeline and report work from being built on fragile persistence or ambiguous date semantics.

**NorthCharts should grow by making the existing workflow deeper and more connected—not by losing the clarity that made the current version work.**
