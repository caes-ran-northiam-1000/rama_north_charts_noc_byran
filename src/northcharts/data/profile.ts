import type { Dataset } from "./types";

export interface NumericProfile {
  count: number;
  missing: number;
  invalid: number;
  min: number | null;
  max: number | null;
  mean: number | null;
  median: number | null;
  standardDeviation: number | null;
  q1: number | null;
  q3: number | null;
  distinct: number;
}

export interface CategoryProfile {
  count: number;
  missing: number;
  distinct: number;
  topValues: Array<{ value: string; count: number }>;
}

export type FieldProfile =
  | { kind: "numeric"; profile: NumericProfile }
  | { kind: "categorical"; profile: CategoryProfile };

function quantile(sorted: readonly number[], p: number): number | null {
  if (!sorted.length) return null;
  const position = Math.min(1, Math.max(0, p)) * (sorted.length - 1);
  const low = Math.floor(position);
  const high = Math.ceil(position);
  return sorted[low] + (sorted[high] - sorted[low]) * (position - low);
}

export function profileField(dataset: Dataset, fieldId: string): FieldProfile | null {
  const field = dataset.fields.find((candidate) => candidate.id === fieldId);
  if (!field) return null;
  const values = dataset.records.map((record) => record.values[fieldId]);
  const present = values.filter((value) => value !== null && value !== undefined && value !== "");
  if (field.role === "measure") {
    const numbers = present.filter((value): value is number => typeof value === "number" && Number.isFinite(value));
    const sorted = [...numbers].sort((a, b) => a - b);
    const average = numbers.length ? numbers.reduce((sum, value) => sum + value, 0) / numbers.length : null;
    const variance = average === null ? null : numbers.reduce((sum, value) => sum + (value - average) ** 2, 0) / Math.max(1, numbers.length - 1);
    return {
      kind: "numeric",
      profile: {
        count: numbers.length,
        missing: values.length - present.length,
        invalid: present.length - numbers.length,
        min: sorted[0] ?? null,
        max: sorted[sorted.length - 1] ?? null,
        mean: average,
        median: quantile(sorted, 0.5),
        standardDeviation: variance === null ? null : Math.sqrt(variance),
        q1: quantile(sorted, 0.25),
        q3: quantile(sorted, 0.75),
        distinct: new Set(numbers).size,
      },
    };
  }
  const frequencies = new Map<string, number>();
  for (const value of present) {
    const label = String(value);
    frequencies.set(label, (frequencies.get(label) ?? 0) + 1);
  }
  return {
    kind: "categorical",
    profile: {
      count: present.length,
      missing: values.length - present.length,
      distinct: frequencies.size,
      topValues: [...frequencies].map(([value, count]) => ({ value, count })).sort((a, b) => b.count - a.count || a.value.localeCompare(b.value, "en-US")).slice(0, 8),
    },
  };
}

export function profileDataset(dataset: Dataset): Array<{ fieldId: string; fieldName: string; fieldType: string; profile: FieldProfile }> {
  return dataset.fields.flatMap((field) => {
    const profile = profileField(dataset, field.id);
    return profile ? [{ fieldId: field.id, fieldName: field.name, fieldType: field.dataType ?? (field.role === "measure" ? "number" : "text"), profile }] : [];
  });
}

export function datasetQuality(dataset: Dataset): { rows: number; columns: number; missingCells: number; duplicateRows: number; completeness: number } {
  const cells = dataset.records.length * dataset.fields.length;
  let missingCells = 0;
  const signatures = new Set<string>();
  let duplicateRows = 0;
  for (const record of dataset.records) {
    for (const field of dataset.fields) {
      const value = record.values[field.id];
      if (value === null || value === undefined || value === "") missingCells += 1;
    }
    const signature = JSON.stringify(dataset.fields.map((field) => record.values[field.id] ?? null));
    if (signatures.has(signature)) duplicateRows += 1;
    else signatures.add(signature);
  }
  return {
    rows: dataset.records.length,
    columns: dataset.fields.length,
    missingCells,
    duplicateRows,
    completeness: cells === 0 ? 100 : ((cells - missingCells) / cells) * 100,
  };
}
