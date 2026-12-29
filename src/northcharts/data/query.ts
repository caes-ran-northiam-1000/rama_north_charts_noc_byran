import type { CellValue, Dataset, Field } from "./types";
import { LIMITS } from "./limits";
import { newId } from "./samples";

export type FilterOperator =
  | "equals" | "not-equals" | "contains" | "starts-with"
  | "greater-than" | "less-than" | "is-empty" | "is-not-empty";

export interface DatasetFilter {
  fieldId: string;
  operator: FilterOperator;
  value?: string;
}

export type Aggregation = "sum" | "mean" | "median" | "min" | "max" | "count";
export type JoinMode = "inner" | "left";

const isEmpty = (value: CellValue | undefined): boolean =>
  value === null || value === undefined || value === "";

function compareValues(left: CellValue | undefined, right: string): number | null {
  if (typeof left === "number") {
    const numeric = Number(right);
    return Number.isFinite(numeric) ? left - numeric : null;
  }
  if (typeof left === "string") return left.localeCompare(right, "en-US", { numeric: true, sensitivity: "base" });
  return null;
}

function matchesFilter(value: CellValue | undefined, filter: DatasetFilter): boolean {
  if (filter.operator === "is-empty") return isEmpty(value);
  if (filter.operator === "is-not-empty") return !isEmpty(value);
  if (isEmpty(value)) return false;
  const expected = filter.value ?? "";
  if (filter.operator === "equals") {
    return typeof value === "number" ? compareValues(value, expected) === 0 : String(value).toLocaleLowerCase() === expected.toLocaleLowerCase();
  }
  if (filter.operator === "not-equals") {
    return typeof value === "number" ? compareValues(value, expected) !== 0 : String(value).toLocaleLowerCase() !== expected.toLocaleLowerCase();
  }
  if (filter.operator === "contains") return String(value).toLocaleLowerCase().includes(expected.toLocaleLowerCase());
  if (filter.operator === "starts-with") return String(value).toLocaleLowerCase().startsWith(expected.toLocaleLowerCase());
  const comparison = compareValues(value, expected);
  if (comparison === null) return false;
  return filter.operator === "greater-than" ? comparison > 0 : comparison < 0;
}

/** Apply an AND filter set, preserving source order and record identity. */
export function filterDataset(dataset: Dataset, filters: readonly DatasetFilter[]): Dataset {
  if (filters.length === 0) return dataset;
  const valid = filters.filter((filter) => dataset.fields.some((field) => field.id === filter.fieldId));
  if (valid.length === 0) return dataset;
  const records = dataset.records.filter((record) =>
    valid.every((filter) => matchesFilter(record.values[filter.fieldId], filter)),
  );
  if (records.length === dataset.records.length) return dataset;
  return { ...dataset, records };
}

function uniqueFieldName(candidate: string, used: Set<string>): string {
  const base = candidate.trim().slice(0, LIMITS.maxNameLength) || "Column";
  let result = base;
  let suffix = 2;
  while (used.has(result.toLocaleLowerCase())) {
    const ending = " (" + suffix++ + ")";
    result = base.slice(0, Math.max(1, LIMITS.maxNameLength - ending.length)) + ending;
  }
  used.add(result.toLocaleLowerCase());
  return result;
}

function formatGroup(value: CellValue | undefined): string {
  return isEmpty(value) ? "(blank)" : String(value);
}

function aggregate(values: readonly number[], operation: Aggregation): number | null {
  if (operation === "count") return values.length;
  if (!values.length) return null;
  if (operation === "min") return Math.min(...values);
  if (operation === "max") return Math.max(...values);
  if (operation === "sum") return values.reduce((sum, value) => sum + value, 0);
  if (operation === "mean") return values.reduce((sum, value) => sum + value, 0) / values.length;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

function valuesFor(dataset: Dataset, fieldId: string, records: Dataset["records"]): number[] {
  return records.flatMap((record) => {
    const value = record.values[fieldId];
    return typeof value === "number" && Number.isFinite(value) ? [value] : [];
  });
}

/** Group rows and calculate one measure, returning a new, independent dataset. */
export function aggregateDataset(
  dataset: Dataset,
  groupFieldId: string,
  measureFieldId: string,
  operation: Aggregation,
  name?: string,
): Dataset {
  const groupField = dataset.fields.find((field) => field.id === groupFieldId && field.role === "category");
  const measureField = dataset.fields.find((field) => field.id === measureFieldId && field.role === "measure");
  if (!groupField) throw new Error("Choose a categorical field to group by.");
  if (operation !== "count" && !measureField) throw new Error("Choose a numeric field to aggregate.");
  const buckets = new Map<string, { label: string; rows: Dataset["records"] }>();
  for (const record of dataset.records) {
    const label = formatGroup(record.values[groupField.id]);
    const bucket = buckets.get(label) ?? { label, rows: [] };
    bucket.rows.push(record);
    buckets.set(label, bucket);
  }
  const labels = [...buckets.keys()];
  const resultFieldId = newId("f");
  const resultName = operation === "count" ? "Row count" : operation.charAt(0).toUpperCase() + operation.slice(1) + " of " + measureField!.name;
  const fields: Field[] = [
    { ...groupField, id: newId("f"), name: groupField.name },
    { id: resultFieldId, name: resultName.slice(0, LIMITS.maxNameLength), role: "measure", dataType: "number", unit: operation === "count" ? "rows" : measureField!.unit },
  ];
  const records = labels.map((label) => {
    const rows = buckets.get(label)!.rows;
    const numbers = measureField ? valuesFor(dataset, measureField.id, rows) : [];
    return {
      id: newId("r"),
      values: {
        [fields[0].id]: label,
        [resultFieldId]: aggregate(numbers.length ? numbers : operation === "count" ? rows.map(() => 1) : [], operation),
      },
    };
  });
  return {
    id: newId("ds"),
    name: (name?.trim() || (dataset.name + " — " + operation + " by " + groupField.name)).slice(0, LIMITS.maxNameLength),
    fields, records,
  };
}

/** Create a cross-tab dataset suitable for heatmaps and matrix comparisons. */
export function pivotDataset(
  dataset: Dataset,
  rowFieldId: string,
  columnFieldId: string,
  measureFieldId: string,
  operation: Aggregation = "sum",
  name?: string,
): Dataset {
  const rowField = dataset.fields.find((field) => field.id === rowFieldId && field.role === "category");
  const columnField = dataset.fields.find((field) => field.id === columnFieldId && field.role === "category");
  const measureField = dataset.fields.find((field) => field.id === measureFieldId && field.role === "measure");
  if (!rowField || !columnField || rowField.id === columnField.id) throw new Error("Choose two different categorical fields for the pivot rows and columns.");
  if (!measureField) throw new Error("Choose a numeric field for the pivot values.");

  const rowLabels: string[] = [];
  const columnLabels: string[] = [];
  const cells = new Map<string, number[]>();
  for (const record of dataset.records) {
    const row = formatGroup(record.values[rowField.id]);
    const column = formatGroup(record.values[columnField.id]);
    if (!rowLabels.includes(row)) rowLabels.push(row);
    if (!columnLabels.includes(column)) columnLabels.push(column);
    const value = record.values[measureField.id];
    if (typeof value === "number" && Number.isFinite(value)) {
      const key = JSON.stringify([row, column]);
      const list = cells.get(key) ?? [];
      list.push(value);
      cells.set(key, list);
    }
  }
  if (columnLabels.length + 1 > LIMITS.maxFieldsPerDataset) {
    throw new Error("This pivot creates " + columnLabels.length + " value columns. Reduce the number of categories to stay within the " + LIMITS.maxFieldsPerDataset + "-column limit.");
  }
  const usedNames = new Set<string>([rowField.name.toLocaleLowerCase()]);
  const rowOutputId = newId("f");
  const outputFields: Field[] = [{ ...rowField, id: rowOutputId }];
  const columnIds = new Map<string, string>();
  for (const label of columnLabels) {
    const id = newId("f");
    columnIds.set(label, id);
    outputFields.push({
      id,
      name: uniqueFieldName(label, usedNames),
      role: "measure",
      dataType: "number",
      unit: measureField.unit,
    });
  }
  const records = rowLabels.map((row) => {
    const values: Record<string, CellValue> = { [rowOutputId]: row };
    for (const column of columnLabels) {
      const id = columnIds.get(column)!;
      const numbers = cells.get(JSON.stringify([row, column])) ?? [];
      values[id] = aggregate(numbers, operation);
    }
    return { id: newId("r"), values };
  });
  return {
    id: newId("ds"),
    name: (name?.trim() || (dataset.name + " — pivot")).slice(0, LIMITS.maxNameLength),
    fields: outputFields, records,
  };
}

function joinKey(value: CellValue | undefined): string | null {
  if (isEmpty(value)) return null;
  if (typeof value === "number") return "n:" + value;
  return "s:" + value.trim().toLocaleLowerCase();
}

/** Left or inner equi-join. Duplicate keys are retained as multiple matching rows. */
export function joinDatasets(
  left: Dataset,
  right: Dataset,
  leftKeyId: string,
  rightKeyId: string,
  mode: JoinMode = "left",
  name?: string,
): Dataset {
  if (left.id === right.id) throw new Error("Choose a different dataset to join.");
  const leftKey = left.fields.find((field) => field.id === leftKeyId);
  const rightKey = right.fields.find((field) => field.id === rightKeyId);
  if (!leftKey || !rightKey || leftKey.role !== rightKey.role) {
    throw new Error("Choose join columns with compatible category/measure roles.");
  }
  const index = new Map<string, Dataset["records"]>();
  for (const record of right.records) {
    const key = joinKey(record.values[rightKeyId]);
    if (key === null) continue;
    const rows = index.get(key) ?? [];
    rows.push(record);
    index.set(key, rows);
  }

  const usedNames = new Set<string>();
  const leftFields = left.fields.map((field) => ({ ...field, id: newId("f"), name: uniqueFieldName(field.name, usedNames) }));
  const rightFields = right.fields.filter((field) => field.id !== rightKeyId).map((field) => ({
    ...field,
    id: newId("f"),
    name: uniqueFieldName(right.name + " · " + field.name, usedNames),
  }));
  if (leftFields.length + rightFields.length > LIMITS.maxFieldsPerDataset) {
    throw new Error("The joined result would exceed the " + LIMITS.maxFieldsPerDataset + "-column limit.");
  }

  const records: Dataset["records"] = [];
  for (const leftRecord of left.records) {
    const key = joinKey(leftRecord.values[leftKeyId]);
    const matches = key === null ? [] : index.get(key) ?? [];
    if (!matches.length) {
      if (mode === "left") {
        const values: Record<string, CellValue> = {};
        left.fields.forEach((field, i) => { values[leftFields[i].id] = leftRecord.values[field.id] ?? null; });
        rightFields.forEach((field) => { values[field.id] = null; });
        records.push({ id: newId("r"), values });
      }
      continue;
    }
    for (const match of matches) {
      if (records.length >= LIMITS.maxRecordsPerDataset) {
        throw new Error("The joined result exceeds the " + LIMITS.maxRecordsPerDataset + "-row limit. Try filtering the source datasets first.");
      }
      const values: Record<string, CellValue> = {};
      left.fields.forEach((field, i) => { values[leftFields[i].id] = leftRecord.values[field.id] ?? null; });
      right.fields.filter((field) => field.id !== rightKeyId).forEach((field, i) => { values[rightFields[i].id] = match.values[field.id] ?? null; });
      records.push({ id: newId("r"), values });
    }
  }
  return {
    id: newId("ds"),
    name: (name?.trim() || (left.name + " + " + right.name)).slice(0, LIMITS.maxNameLength),
    fields: [...leftFields, ...rightFields],
    records,
  };
}
