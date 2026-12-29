import type { Dataset } from "./types";

export type DatasetInsightSeverity = "note" | "warning";
export interface DatasetInsight {
  id: string;
  severity: DatasetInsightSeverity;
  title: string;
  detail: string;
}

const isPresent = (value: unknown): boolean => value !== null && value !== undefined && value !== "";

function quantile(sorted: readonly number[], fraction: number): number {
  const position = (sorted.length - 1) * fraction;
  const lower = Math.floor(position);
  const upper = Math.ceil(position);
  return sorted[lower] + (sorted[upper] - sorted[lower]) * (position - lower);
}

function correlation(left: readonly number[], right: readonly number[]): number | null {
  if (left.length < 4 || left.length !== right.length) return null;
  const meanLeft = left.reduce((sum, value) => sum + value, 0) / left.length;
  const meanRight = right.reduce((sum, value) => sum + value, 0) / right.length;
  let covariance = 0;
  let varianceLeft = 0;
  let varianceRight = 0;
  for (let index = 0; index < left.length; index += 1) {
    const a = left[index] - meanLeft;
    const b = right[index] - meanRight;
    covariance += a * b;
    varianceLeft += a * a;
    varianceRight += b * b;
  }
  const denominator = Math.sqrt(varianceLeft * varianceRight);
  return denominator > 0 ? covariance / denominator : null;
}

const format = (value: number): string =>
  new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 }).format(value);

/**
 * Produces transparent, deterministic observations from the current dataset.
 * These are descriptive checks, not causal explanations or automated decisions.
 */
export function analyseDataset(dataset: Dataset): DatasetInsight[] {
  const insights: DatasetInsight[] = [];
  const rowCount = dataset.records.length;

  if (rowCount === 0) {
    return [{ id: "empty-dataset", severity: "note", title: "Dataset is empty", detail: "Import or add rows to see data-quality checks and statistical observations." }];
  }

  let missingCells = 0;
  for (const field of dataset.fields) {
    const values = dataset.records.map((record) => record.values[field.id]);
    const missing = values.filter((value) => !isPresent(value)).length;
    missingCells += missing;
    if (missing > 0 && (missing / rowCount >= 0.1 || missing >= 3)) {
      insights.push({
        id: `missing:${field.id}`,
        severity: missing / rowCount >= 0.25 ? "warning" : "note",
        title: `${field.name} has missing values`,
        detail: `${missing} of ${rowCount} rows (${format((missing / rowCount) * 100)}%) are blank in this column.`,
      });
    }
  }

  const signatures = new Set<string>();
  let duplicateRows = 0;
  for (const record of dataset.records) {
    const signature = JSON.stringify(dataset.fields.map((field) => record.values[field.id] ?? null));
    if (signatures.has(signature)) duplicateRows += 1;
    else signatures.add(signature);
  }
  if (duplicateRows > 0) {
    insights.push({
      id: "duplicate-rows",
      severity: "warning",
      title: "Repeated rows detected",
      detail: `${duplicateRows} row${duplicateRows === 1 ? "" : "s"} duplicate an earlier row across all columns. Review before aggregating totals.`,
    });
  }

  const numericFields = dataset.fields.filter((field) => field.role === "measure");
  for (const field of numericFields) {
    const values = dataset.records
      .map((record) => record.values[field.id])
      .filter((value): value is number => typeof value === "number" && Number.isFinite(value))
      .sort((a, b) => a - b);
    if (values.length >= 5) {
      const q1 = quantile(values, 0.25);
      const q3 = quantile(values, 0.75);
      const spread = q3 - q1;
      if (spread > 0) {
        const lower = q1 - 1.5 * spread;
        const upper = q3 + 1.5 * spread;
        const outliers = values.filter((value) => value < lower || value > upper);
        if (outliers.length > 0) {
          insights.push({
            id: `outliers:${field.id}`,
            severity: "note",
            title: `Potential outliers in ${field.name}`,
            detail: `${outliers.length} of ${values.length} numeric values fall beyond the 1.5×IQR fences (${format(lower)} to ${format(upper)}). Check context before removing them.`,
          });
        }
      }
    }
  }

  const categoricalFields = dataset.fields.filter((field) =>
    field.role === "category" && field.dataType !== "identifier" && field.dataType !== "date",
  );
  for (const field of categoricalFields) {
    const values = dataset.records.map((record) => record.values[field.id]).filter(isPresent).map(String);
    if (values.length < 5) continue;
    const counts = new Map<string, number>();
    for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1);
    const top = [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "en-US"))[0];
    if (top && top[1] / values.length >= 0.8 && counts.size > 1) {
      insights.push({
        id: `concentration:${field.id}`,
        severity: "note",
        title: `${field.name} is highly concentrated`,
        detail: `“${top[0]}” appears in ${top[1]} of ${values.length} populated rows (${format((top[1] / values.length) * 100)}%). Other categories may be difficult to compare at this scale.`,
      });
    }
  }

  // Bound pairwise checks for wide datasets; report only a small, deterministic shortlist.
  const correlationFields = numericFields.slice(0, 12);
  if (numericFields.length > correlationFields.length) {
    insights.push({
      id: "correlation-scope",
      severity: "note",
      title: "Pairwise scan scoped to 12 numeric fields",
      detail: "To keep profiling responsive, pairwise associations use the first 12 numeric columns in dataset order.",
    });
  }
  let correlationCount = 0;
  for (let leftIndex = 0; leftIndex < correlationFields.length && correlationCount < 3; leftIndex += 1) {
    for (let rightIndex = leftIndex + 1; rightIndex < correlationFields.length && correlationCount < 3; rightIndex += 1) {
      const leftField = correlationFields[leftIndex];
      const rightField = correlationFields[rightIndex];
      const pairs = dataset.records.flatMap((record) => {
        const left = record.values[leftField.id];
        const right = record.values[rightField.id];
        return typeof left === "number" && Number.isFinite(left) && typeof right === "number" && Number.isFinite(right)
          ? [{ left, right }]
          : [];
      });
      const r = correlation(pairs.map((pair) => pair.left), pairs.map((pair) => pair.right));
      if (r === null || Math.abs(r) < 0.75) continue;
      correlationCount += 1;
      insights.push({
        id: `correlation:${leftField.id}:${rightField.id}`,
        severity: "note",
        title: `Strong association: ${leftField.name} and ${rightField.name}`,
        detail: `Pearson r = ${r.toFixed(2)} across ${pairs.length} complete rows. This is a descriptive association, not evidence of causation.`,
      });
    }
  }

  if (insights.length === 0) {
    const totalCells = rowCount * dataset.fields.length;
    const completeness = totalCells === 0 ? 100 : ((totalCells - missingCells) / totalCells) * 100;
    return [{
      id: "no-priority-findings",
      severity: "note",
      title: "No high-priority signals found",
      detail: `The basic checks found no notable missingness, exact duplicate rows, strong pairwise associations, or IQR outliers. Completeness is ${format(completeness)}%.`,
    }];
  }
  return insights.slice(0, 7);
}
