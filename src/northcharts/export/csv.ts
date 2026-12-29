import type { Dataset } from "@/data/types";
import type { RenderInput } from "@/artefacts/types";
import type { ArtefactTypeId } from "@/data/types";
import { histogramBins } from "@/artefacts/geometry";
import { boxStats, groupValues, linearRegression } from "@/artefacts/stats";
import { paretoItems } from "@/artefacts/charts/pareto";
import { buildMatrix } from "@/artefacts/charts/heatmap";

/**
 * One CSV cell. Text that starts with =, +, - or @ is prefixed with an apostrophe,
 * because spreadsheet programs would otherwise run it as a formula (CSV injection).
 * Numbers are written as numbers and are never altered.
 */
export function csvCell(value: unknown): string {
  if (typeof value === "number") return Number.isFinite(value) ? String(value) : "";
  let text = String(value ?? "");
  // Excel and similar clients can trim leading whitespace before evaluating formulas.
  if (/^[\s\u00a0]*[=+\-@]/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
}

const row = (cells: readonly unknown[]) => cells.map(csvCell).join(",");

/** The whole dataset exactly as stored, one header row then one row per record. */
export function datasetToCsv(dataset: Dataset): string {
  return [
    row(dataset.fields.map((f) => f.name)),
    ...dataset.records.map((r) => row(dataset.fields.map((f) => r.values[f.id] ?? ""))),
  ].join("\r\n");
}

export interface PlottedCsv {
  /** Exactly the rows that were drawn, so a figure can be audited against its numbers. */
  data: string;
  /** Statistics computed for the figure (fit, quartiles, bins), where the chart has any. */
  summary?: string;
}

/** CSV sidecar for a rendered chart: the plotted rows plus any statistics the chart derived. */
export function plottedDataCsv(type: ArtefactTypeId, input: RenderInput): PlottedCsv {
  const axes = input.axes ?? {};
  const header: string[] = [axes.category?.name ?? "Label", axes.measure?.name ?? "Value"];
  const hasM2 = input.points.some((p) => p.value2 !== undefined);
  const hasM3 = input.points.some((p) => p.value3 !== undefined);
  const hasG = input.points.some((p) => p.group !== undefined);
  if (hasM2) header.push(axes.measure2?.name ?? "Value 2");
  if (hasM3) header.push(axes.measure3?.name ?? "Value 3");
  if (hasG) header.push(axes.category2?.name ?? "Group");
  const lines = [
    row(header),
    ...input.points.map((p) => {
      const cells: unknown[] = [p.label, p.value];
      if (hasM2) cells.push(p.value2 ?? "");
      if (hasM3) cells.push(p.value3 ?? "");
      if (hasG) cells.push(p.group ?? "");
      return row(cells);
    }),
  ];
  const data = lines.join("\r\n");

  let summary: string | undefined;
  if (type === "scatter") {
    const pts = input.points.filter((p) => p.value2 !== undefined);
    const reg = linearRegression(pts.map((p) => p.value), pts.map((p) => p.value2 as number));
    if (reg) {
      summary = [row(["statistic", "value"]), row(["n", reg.n]), row(["slope", reg.slope]), row(["intercept", reg.intercept]), row(["r", reg.r]), row(["r_squared", reg.r2])].join("\r\n");
    }
  } else if (type === "boxplot") {
    const rows = groupValues(input.points).flatMap((g) => {
      const s = boxStats(g.values);
      return s ? [row([g.label, s.n, s.min, s.q1, s.median, s.q3, s.max, s.mean, s.lowerWhisker, s.upperWhisker, s.outliers.length])] : [];
    });
    summary = [row(["group", "n", "min", "q1", "median", "q3", "max", "mean", "lower_whisker", "upper_whisker", "outliers"]), ...rows].join("\r\n");
  } else if (type === "histogram") {
    summary = [row(["bin_start", "bin_end", "count"]), ...histogramBins(input.points.map((p) => p.value)).map((b) => row([b.start, b.end, b.count]))].join("\r\n");
  } else if (type === "pareto") {
    summary = [row(["label", "value", "cumulative_percent"]), ...paretoItems(input).map((i) => row([i.label, i.value, i.cumulative]))].join("\r\n");
  } else if (type === "heatmap") {
    const m = buildMatrix(input);
    const rows: string[] = [];
    for (const r of m.rows) for (const c of m.cols) {
      const cell = m.cells.get(`${r}\u0000${c}`);
      if (cell) rows.push(row([r, c, cell.value, cell.n]));
    }
    summary = [row(["row", "column", "mean_value", "n"]), ...rows].join("\r\n");
  } else if (type === "violin") {
    const rows = groupValues(input.points).flatMap((group) => {
      const stats = boxStats(group.values);
      return stats ? [row([group.label, stats.n, stats.min, stats.q1, stats.median, stats.q3, stats.max, stats.mean])] : [];
    });
    summary = [row(["group", "n", "min", "q1", "median", "q3", "max", "mean"]), ...rows].join("\r\n");
  } else if (type === "ecdf") {
    const sorted = input.points.map((point) => point.value).filter(Number.isFinite).sort((a, b) => a - b);
    summary = [row(["value", "cumulative_count", "cumulative_probability"]), ...sorted.map((value, index) => row([value, index + 1, (index + 1) / sorted.length]))].join("\r\n");
  } else if (["bar-grouped", "bar-stacked", "line-multi"].includes(type)) {
    const grouped = new Map<string, { label: string; group: string; sum: number; count: number }>();
    for (const point of input.points) {
      const group = point.group ?? "Series 1";
      const key = `${point.label}\u0000${group}`;
      const item = grouped.get(key) ?? { label: point.label, group, sum: 0, count: 0 };
      item.sum += point.value; item.count += 1; grouped.set(key, item);
    }
    const rows = [...grouped.values()].map((item) => row([item.label, item.group, item.sum / item.count, item.count]));
    summary = [row(["category", "series", "mean_value", "observations"]), ...rows].join("\r\n");
  }
  return { data, summary };
}
