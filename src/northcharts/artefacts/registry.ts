import type { ArtefactTypeId } from "@/data/types";
import { renderPie, describePie } from "./charts/pie";
import { describeBars, renderBars } from "./charts/bars";
import { describeLine, renderLine } from "./charts/line";
import { describeArea, renderArea } from "./charts/area";
import { describeKpi, renderKpi } from "./charts/kpi";
import { describeTable, renderTable } from "./charts/table";
import { describeRadar, renderRadar } from "./charts/radar";
import { describeFunnel, renderFunnel } from "./charts/funnel";
import { describeWaterfall, renderWaterfall } from "./charts/waterfall";
import { describeTreemap, renderTreemap } from "./charts/treemap";
import { renderHistogram, describeHistogram } from "./charts/histogram";
import { describeLollipop, renderLollipop } from "./charts/lollipop";
import { renderScatter, describeScatter } from "./charts/scatter";
import { renderBubble, describeBubble } from "./charts/bubble";
import { renderHeatmap, describeHeatmap } from "./charts/heatmap";
import { renderBullet, describeBullet } from "./charts/bullet";
import { renderBoxplot, describeBoxplot } from "./charts/boxplot";
import { renderBarError, describeBarError } from "./charts/errorbars";
import { renderForest, describeForest } from "./charts/forest";
import { renderDumbbell, describeDumbbell } from "./charts/dumbbell";
import { renderPareto, describePareto } from "./charts/pareto";
import { renderGroupedBars, describeGroupedBars } from "./charts/groupedBars";
import { renderMultiLine, describeMultiLine } from "./charts/multiLine";
import { renderViolin, describeViolin } from "./charts/violin";
import { renderEcdf, describeEcdf } from "./charts/ecdf";
import type { ArtefactDefinition } from "./types";

/**
 * The single list of artefact types the editor understands. Adding a chart
 * means adding one entry here; the editor, history, persistence and export
 * need no changes.
 */
export const ARTEFACTS: readonly ArtefactDefinition[] = [
  {
    id: "pie",
    label: "Pie chart",
    family: "part-to-whole",
    description: "Shares of a whole. Best for 2 to 6 categories.",
    requireNonNegative: true,
    minPoints: 1,
    render: (input, size) => renderPie(input, size, 0, "pie"),
    describe: describePie,
  },
  {
    id: "donut",
    label: "Donut chart",
    family: "part-to-whole",
    description: "Shares of a whole with the centre open.",
    requireNonNegative: true,
    minPoints: 1,
    render: (input, size) => renderPie(input, size, 0.58, "donut"),
    describe: (input) => describePie(input).replace("Pie chart", "Donut chart"),
  },
  {
    id: "bar-vertical",
    label: "Bar chart (vertical)",
    family: "comparison",
    description: "Compare values across categories.",
    requireNonNegative: false,
    minPoints: 1,
    render: (input, size) => renderBars("vertical", input, size),
    describe: (input) => describeBars("vertical", input),
  },
  {
    id: "bar-horizontal",
    label: "Bar chart (horizontal)",
    family: "comparison",
    description: "Compare values when category names are long.",
    requireNonNegative: false,
    minPoints: 1,
    render: (input, size) => renderBars("horizontal", input, size),
    describe: (input) => describeBars("horizontal", input),
  },
  {
    id: "lollipop",
    label: "Lollipop chart",
    family: "comparison",
    description: "A clean dot-and-stem comparison, including positive and negative values.",
    requireNonNegative: false,
    minPoints: 1,
    render: renderLollipop,
    describe: describeLollipop,
  },
  {
    id: "line",
    label: "Line chart",
    family: "change-over-time",
    description: "Change across ordered categories such as months.",
    requireNonNegative: false,
    minPoints: 2,
    render: (input, size) => renderLine(input, size),
    describe: describeLine,
  },
  {
    id: "area",
    label: "Area chart",
    family: "change-over-time",
    description: "Volume over ordered categories, with the area under the line filled.",
    requireNonNegative: false,
    minPoints: 2,
    render: renderArea,
    describe: describeArea,
  },
  {
    id: "kpi",
    label: "KPI cards",
    family: "metrics",
    description: "One figure per row, with its share of the combined total.",
    requireNonNegative: false,
    minPoints: 1,
    render: renderKpi,
    describe: describeKpi,
  },
  {
    id: "table",
    label: "Table",
    family: "metrics",
    description: "Labels and values in a readable grid. Exports as a graphic.",
    requireNonNegative: false,
    minPoints: 1,
    render: renderTable,
    describe: describeTable,
  },
  {
    id: "radar",
    label: "Radar chart",
    family: "comparison",
    description: "Compare a set of dimensions on a radial scale. Best with 3–8 categories.",
    requireNonNegative: true,
    minPoints: 3,
    render: renderRadar,
    describe: describeRadar,
  },
  {
    id: "funnel",
    label: "Funnel chart",
    family: "flow",
    description: "Show ordered stages such as visits, leads, and conversions.",
    requireNonNegative: true,
    minPoints: 2,
    render: renderFunnel,
    describe: describeFunnel,
  },
  {
    id: "waterfall",
    label: "Waterfall chart",
    family: "flow",
    description: "Show how positive and negative changes build to a final total.",
    requireNonNegative: false,
    minPoints: 2,
    render: renderWaterfall,
    describe: describeWaterfall,
  },
  {
    id: "treemap",
    label: "Treemap",
    family: "part-to-whole",
    description: "Compare category contributions using proportional areas.",
    requireNonNegative: true,
    minPoints: 1,
    render: renderTreemap,
    describe: describeTreemap,
  },
  {
    id: "histogram",
    label: "Histogram",
    family: "distribution",
    description: "How values are spread across equal-width ranges.",
    requireNonNegative: false,
    minPoints: 3,
    allowRepeatedLabels: true,
    fieldLabels: { category: "Sample label", measure: "Values (number)" },
    render: (input, size) => renderHistogram(input, size),
    describe: describeHistogram,
  },
  {
    id: "scatter",
    label: "Scatter plot",
    family: "relationship",
    description: "Two numbers per point, with an optional fitted line and R².",
    requireNonNegative: false,
    minPoints: 3,
    allowRepeatedLabels: true,
    fieldLabels: { category: "Point label", measure: "X values (number)" },
    slots: [{ key: "measure2", label: "Y values", required: true, hint: "Add a second number column." }],
    options: ["trendline"],
    render: renderScatter,
    describe: describeScatter,
  },
  {
    id: "bubble",
    label: "Bubble chart",
    family: "relationship",
    description: "A scatter plot where a third number sets the bubble area.",
    requireNonNegative: false,
    minPoints: 2,
    allowRepeatedLabels: true,
    fieldLabels: { category: "Bubble label", measure: "X values (number)" },
    slots: [
      { key: "measure2", label: "Y values", required: true, hint: "Add a second number column." },
      { key: "measure3", label: "Bubble size", required: true, hint: "Add a third number column. Sizes must be above zero." },
    ],
    render: renderBubble,
    describe: describeBubble,
  },
  {
    id: "heatmap",
    label: "Heatmap",
    family: "relationship",
    description: "Intensity of a number across two sets of labels. Repeated pairs are averaged.",
    requireNonNegative: false,
    minPoints: 2,
    allowRepeatedLabels: true,
    fieldLabels: { category: "Rows (label)", measure: "Cell values (number)" },
    slots: [{ key: "category2", label: "Columns", required: true, hint: "Add a second text column." }],
    render: renderHeatmap,
    describe: describeHeatmap,
  },
  {
    id: "bullet",
    label: "Bullet chart",
    family: "metrics",
    description: "Actual against target for each item, with percent of target.",
    requireNonNegative: false,
    minPoints: 1,
    fieldLabels: { measure: "Actual (number)" },
    slots: [{ key: "measure2", label: "Target", required: true, hint: "Add a second number column." }],
    render: renderBullet,
    describe: describeBullet,
  },
  {
    id: "boxplot",
    label: "Box plot",
    family: "distribution",
    description: "Spread of repeated measurements per group: median, quartiles, outliers.",
    requireNonNegative: false,
    minPoints: 3,
    allowRepeatedLabels: true,
    fieldLabels: { category: "Group (label)", measure: "Measurements (number)" },
    render: renderBoxplot,
    describe: describeBoxplot,
  },
  {
    id: "bar-error",
    label: "Bar chart with error bars",
    family: "uncertainty",
    description: "Bars with a plus-or-minus interval, for means with SD, SEM or CI.",
    requireNonNegative: false,
    minPoints: 1,
    fieldLabels: { measure: "Mean / value (number)" },
    slots: [{ key: "measure2", label: "Error (±)", required: true, hint: "Add a number column holding the half-width." }],
    render: renderBarError,
    describe: describeBarError,
  },
  {
    id: "forest",
    label: "Forest plot",
    family: "uncertainty",
    description: "Effect estimates with intervals and a reference line, for comparing studies or runs.",
    requireNonNegative: false,
    minPoints: 1,
    fieldLabels: { category: "Study / group (label)", measure: "Estimate (number)" },
    slots: [{ key: "measure2", label: "Interval (±)", required: true, hint: "Add a number column holding the half-width." }],
    options: ["referenceValue"],
    render: renderForest,
    describe: describeForest,
  },
  {
    id: "dumbbell",
    label: "Dumbbell chart",
    family: "comparison",
    description: "Before and after for each item, joined by a line.",
    requireNonNegative: false,
    minPoints: 1,
    fieldLabels: { measure: "From (number)" },
    slots: [{ key: "measure2", label: "To", required: true, hint: "Add a second number column." }],
    render: renderDumbbell,
    describe: describeDumbbell,
  },
  {
    id: "pareto",
    label: "Pareto chart",
    family: "comparison",
    description: "Sorted bars with a cumulative share line, to find the few that matter most.",
    requireNonNegative: true,
    minPoints: 2,
    render: renderPareto,
    describe: describePareto,
  },
  {
    id: "bar-grouped",
    label: "Grouped bar chart",
    family: "multi-series",
    description: "Compare several series side by side within each category. A second label column identifies each series.",
    requireNonNegative: false,
    minPoints: 2,
    allowRepeatedLabels: true,
    slots: [{ key: "category2", label: "Series / group", required: true, hint: "Add a second categorical column such as Region or Product." }],
    render: (input, size) => renderGroupedBars(input, size, "grouped"),
    describe: (input) => describeGroupedBars(input, "grouped"),
  },
  {
    id: "bar-stacked",
    label: "Stacked bar chart",
    family: "multi-series",
    description: "Show how several series build positive and negative totals within each category.",
    requireNonNegative: false,
    minPoints: 2,
    allowRepeatedLabels: true,
    slots: [{ key: "category2", label: "Series / group", required: true, hint: "Add a second categorical column such as Region or Product." }],
    render: (input, size) => renderGroupedBars(input, size, "stacked"),
    describe: (input) => describeGroupedBars(input, "stacked"),
  },
  {
    id: "line-multi",
    label: "Multi-series line chart",
    family: "multi-series",
    description: "Track multiple groups across the same ordered categories. Missing combinations remain gaps.",
    requireNonNegative: false,
    minPoints: 3,
    allowRepeatedLabels: true,
    slots: [{ key: "category2", label: "Series / group", required: true, hint: "Add a second categorical column such as Region or Product." }],
    render: renderMultiLine,
    describe: describeMultiLine,
  },
  {
    id: "violin",
    label: "Violin plot",
    family: "distribution",
    description: "Compare distribution shape across groups using a kernel-density estimate, with median and quartile markers.",
    requireNonNegative: false,
    minPoints: 3,
    allowRepeatedLabels: true,
    fieldLabels: { category: "Group", measure: "Observations" },
    render: renderViolin,
    describe: describeViolin,
  },
  {
    id: "ecdf",
    label: "Cumulative distribution (ECDF)",
    family: "distribution",
    description: "Show the proportion of observations at or below each value without choosing histogram bins.",
    requireNonNegative: false,
    minPoints: 2,
    allowRepeatedLabels: true,
    fieldLabels: { category: "Observation label", measure: "Observed value" },
    render: renderEcdf,
    describe: describeEcdf,
  },
];

export function getArtefact(id: ArtefactTypeId): ArtefactDefinition {
  const found = ARTEFACTS.find((definition) => definition.id === id);
  if (!found) throw new Error(`Unknown artefact type: ${id}`);
  return found;
}

export const ARTEFACT_FAMILY_LABELS: Record<ArtefactDefinition["family"], string> = {
  "part-to-whole": "Part of a whole",
  comparison: "Comparison",
  "change-over-time": "Change over time",
  metrics: "Metrics and targets",
  distribution: "Distribution",
  relationship: "Relationships and matrices",
  uncertainty: "Uncertainty and effect sizes",
  flow: "Flow and process",
  "multi-series": "Multi-series",
};
