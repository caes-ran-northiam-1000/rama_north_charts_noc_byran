import type { CellValue, Dataset, Field } from "./types";
import { newId } from "./samples";
import { LIMITS } from "./limits";

export type TransformResult = { dataset: Dataset; changed: number; description: string };

export function sortDataset(dataset: Dataset, fieldId: string, direction: "asc" | "desc"): Dataset {
  const field = dataset.fields.find((item) => item.id === fieldId);
  if (!field) return dataset;
  const sign = direction === "asc" ? 1 : -1;
  return { ...dataset, records: [...dataset.records].sort((a, b) => {
    const left = a.values[fieldId];
    const right = b.values[fieldId];
    const leftMissing = left === null || left === undefined || left === "";
    const rightMissing = right === null || right === undefined || right === "";
    if (leftMissing && rightMissing) return 0;
    if (leftMissing) return 1;
    if (rightMissing) return -1;
    if (typeof left === "number" && typeof right === "number") return (left - right) * sign;
    return String(left).localeCompare(String(right), "en-US", { numeric: true, sensitivity: "base" }) * sign;
  }) };
}

export function removeDuplicateRows(dataset: Dataset, fieldIds: readonly string[] = dataset.fields.map((field) => field.id)): TransformResult {
  const seen = new Set<string>();
  const records = dataset.records.filter((record) => {
    const signature = JSON.stringify(fieldIds.map((id) => record.values[id] ?? null));
    if (seen.has(signature)) return false;
    seen.add(signature);
    return true;
  });
  const changed = dataset.records.length - records.length;
  return { dataset: changed ? { ...dataset, records } : dataset, changed, description: `Removed ${changed} duplicate row${changed === 1 ? "" : "s"}.` };
}

export function removeEmptyRows(dataset: Dataset): TransformResult {
  const records = dataset.records.filter((record) => dataset.fields.some((field) => {
    const value = record.values[field.id];
    return value !== null && value !== undefined && value !== "";
  }));
  const changed = dataset.records.length - records.length;
  return { dataset: changed ? { ...dataset, records } : dataset, changed, description: `Removed ${changed} empty row${changed === 1 ? "" : "s"}.` };
}

export function trimTextColumn(dataset: Dataset, fieldId: string): TransformResult {
  const field = dataset.fields.find((item) => item.id === fieldId);
  if (!field) return { dataset, changed: 0, description: "Column not found." };
  let changed = 0;
  const records = dataset.records.map((record) => {
    const value = record.values[fieldId];
    if (typeof value !== "string") return record;
    const next = value.trim().replace(/\s+/g, " ");
    if (next === value) return record;
    changed += 1;
    return { ...record, values: { ...record.values, [fieldId]: next || null } };
  });
  return { dataset: changed ? { ...dataset, records } : dataset, changed, description: `Standardised ${changed} cell${changed === 1 ? "" : "s"} in ${field.name}.` };
}

export function fillMissing(dataset: Dataset, fieldId: string, replacement: CellValue): TransformResult {
  const field = dataset.fields.find((item) => item.id === fieldId);
  if (!field) return { dataset, changed: 0, description: "Column not found." };
  let changed = 0;
  const records = dataset.records.map((record) => {
    const value = record.values[fieldId];
    if (value !== null && value !== undefined && value !== "") return record;
    changed += 1;
    return { ...record, values: { ...record.values, [fieldId]: replacement } };
  });
  return { dataset: changed ? { ...dataset, records } : dataset, changed, description: `Filled ${changed} missing cell${changed === 1 ? "" : "s"} in ${field.name}.` };
}

export function addCalculatedColumn(dataset: Dataset, name: string, expression: string): Dataset {
  const trimmedName = name.trim();
  if (!trimmedName) throw new Error("Enter a name for the calculated column.");
  if (trimmedName.length > LIMITS.maxNameLength) throw new Error(`Column names can have at most ${LIMITS.maxNameLength} characters.`);
  if (dataset.fields.length >= LIMITS.maxFieldsPerDataset) throw new Error(`A dataset can have at most ${LIMITS.maxFieldsPerDataset} columns.`);
  if (dataset.fields.some((field) => field.name.toLowerCase() === trimmedName.toLowerCase())) throw new Error("A column with that name already exists.");
  const evaluate = compileFormula(expression, dataset.fields);
  const fieldId = newId("f");
  const field = { id: fieldId, name: trimmedName, role: "measure" as const, dataType: "number" as const };
  const records = dataset.records.map((record) => {
    try {
      const value = evaluate(record.values);
      return { ...record, values: { ...record.values, [fieldId]: Number.isFinite(value) ? value : null } };
    } catch {
      return { ...record, values: { ...record.values, [fieldId]: null } };
    }
  });
  return { ...dataset, fields: [...dataset.fields, field], records };
}

type FormulaToken = { type: "number"; value: number } | { type: "field"; value: string } | { type: "operator"; value: string } | { type: "left" } | { type: "right" };

function tokenizeFormula(expression: string, fields: Dataset["fields"]): FormulaToken[] {
  const tokens: FormulaToken[] = [];
  let index = 0;
  while (index < expression.length) {
    const rest = expression.slice(index);
    const whitespace = rest.match(/^\s+/);
    if (whitespace) { index += whitespace[0].length; continue; }
    const bracket = rest.match(/^\[([^\]]+)\]/);
    if (bracket) {
      const field = fields.find((item) => item.name.toLowerCase() === bracket[1].trim().toLowerCase());
      if (!field) throw new Error(`Unknown column: ${bracket[1]}`);
      tokens.push({ type: "field", value: field.id }); index += bracket[0].length; continue;
    }
    const number = rest.match(/^(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/i);
    if (number) { tokens.push({ type: "number", value: Number(number[0]) }); index += number[0].length; continue; }
    const identifier = rest.match(/^[A-Za-z_][A-Za-z0-9_]*/);
    if (identifier) {
      const field = fields.find((item) => item.name.toLowerCase() === identifier[0].toLowerCase());
      if (!field) throw new Error(`Unknown column: ${identifier[0]}. Use [Column Name] for names with spaces.`);
      tokens.push({ type: "field", value: field.id }); index += identifier[0].length; continue;
    }
    const char = expression[index];
    if ("+-*/^".includes(char)) tokens.push({ type: "operator", value: char });
    else if (char === "(") tokens.push({ type: "left" });
    else if (char === ")") tokens.push({ type: "right" });
    else throw new Error(`Unsupported formula character: ${char}`);
    index += 1;
  }
  return tokens;
}

/** A deliberately small parser: arithmetic only, no eval, property access, or arbitrary function calls. */
function compileFormula(expression: string, fields: Dataset["fields"]): (values: Record<string, CellValue>) => number {
  if (expression.length > 500) throw new Error("Formulas are limited to 500 characters.");
  const tokens = tokenizeFormula(expression, fields);
  if (tokens.length > 256) throw new Error("Formulas are limited to 256 tokens.");
  let cursor = 0;
  const peek = () => tokens[cursor];
  const consume = () => tokens[cursor++];
  const parsePrimary = (): ((values: Record<string, CellValue>) => number) => {
    const token = consume();
    if (!token) throw new Error("The formula is incomplete.");
    if (token.type === "number") return () => token.value;
    if (token.type === "field") return (values) => {
      const value = values[token.value];
      if (typeof value !== "number" || !Number.isFinite(value)) throw new Error("A referenced value is missing or not numeric.");
      return value;
    };
    if (token.type === "operator" && token.value === "-") { const operand = parsePrimary(); return (values) => -operand(values); }
    if (token.type === "operator" && token.value === "+") return parsePrimary();
    if (token.type === "left") {
      const nested = parseExpression(0);
      if (consume()?.type !== "right") throw new Error("Missing closing parenthesis.");
      return nested;
    }
    throw new Error("Expected a number, column reference, or parenthesised expression.");
  };
  const precedence: Record<string, number> = { "+": 1, "-": 1, "*": 2, "/": 2, "^": 3 };
  const parseExpression = (minimum: number): ((values: Record<string, CellValue>) => number) => {
    let left = parsePrimary();
    while (peek()?.type === "operator" && precedence[(peek() as Extract<FormulaToken, { type: "operator" }>).value] >= minimum) {
      const operator = (consume() as Extract<FormulaToken, { type: "operator" }>).value;
      const priority = precedence[operator];
      const right = parseExpression(priority + (operator === "^" ? 0 : 1));
      const previous = left;
      left = (values) => {
        const a = previous(values); const b = right(values);
        if (operator === "+") return a + b;
        if (operator === "-") return a - b;
        if (operator === "*") return a * b;
        if (operator === "/") return b === 0 ? NaN : a / b;
        return a ** b;
      };
    }
    return left;
  };
  if (!tokens.length) throw new Error("Enter a formula such as Revenue - Cost.");
  const compiled = parseExpression(0);
  if (cursor !== tokens.length) throw new Error("The formula contains an unexpected token.");
  return (values) => compiled(values);
}


// Query Lab operations: filter, aggregate, pivot and join.
export type FilterOperator = "equals" | "not-equals" | "contains" | "starts-with" | "greater-than" | "less-than" | "is-empty" | "is-not-empty";
export interface DatasetFilter { fieldId: string; operator: FilterOperator; value?: string; }
export type Aggregation = "sum" | "mean" | "median" | "min" | "max" | "count";
export type JoinMode = "inner" | "left";

const isEmpty = (value: CellValue | undefined): value is null | undefined | "" => value === null || value === undefined || value === "";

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
  if (filter.operator === "equals") return typeof value === "number" ? compareValues(value, expected) === 0 : String(value).toLocaleLowerCase() === expected.toLocaleLowerCase();
  if (filter.operator === "not-equals") {
    if (typeof value === "number") {
      const comparison = compareValues(value, expected);
      return comparison !== null && comparison !== 0;
    }
    return String(value).toLocaleLowerCase() !== expected.toLocaleLowerCase();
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
  const records = dataset.records.filter((record) => valid.every((filter) => matchesFilter(record.values[filter.fieldId], filter)));
  return records.length === dataset.records.length ? dataset : { ...dataset, records };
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

function valuesFor(fieldId: string, records: Dataset["records"]): number[] {
  return records.flatMap((record) => {
    const value = record.values[fieldId];
    return typeof value === "number" && Number.isFinite(value) ? [value] : [];
  });
}

/** Group rows and calculate one measure, returning a new, independent dataset. */
export function aggregateDataset(dataset: Dataset, groupFieldId: string, measureFieldId: string, operation: Aggregation, name?: string): Dataset {
  const groupField = dataset.fields.find((field) => field.id === groupFieldId && field.role === "category");
  const measureField = dataset.fields.find((field) => field.id === measureFieldId && field.role === "measure");
  if (!groupField) throw new Error("Choose a categorical field to group by.");
  if (operation !== "count" && !measureField) throw new Error("Choose a numeric field to aggregate.");
  const buckets = new Map<string, Dataset["records"]>();
  for (const record of dataset.records) {
    const label = formatGroup(record.values[groupField.id]);
    const bucket = buckets.get(label) ?? [];
    bucket.push(record);
    buckets.set(label, bucket);
  }
  const resultFieldId = newId("f");
  const resultName = operation === "count" ? "Row count" : operation.charAt(0).toUpperCase() + operation.slice(1) + " of " + measureField!.name;
  const fields: Field[] = [
    { ...groupField, id: newId("f") },
    { id: resultFieldId, name: resultName.slice(0, LIMITS.maxNameLength), role: "measure", dataType: "number", unit: operation === "count" ? "rows" : measureField!.unit },
  ];
  const records = [...buckets].map(([label, rows]) => {
    const numbers = measureField ? valuesFor(measureField.id, rows) : rows.map(() => 1);
    return { id: newId("r"), values: { [fields[0].id]: label, [resultFieldId]: aggregate(numbers, operation) } };
  });
  return { id: newId("ds"), name: (name?.trim() || (dataset.name + " — " + operation + " by " + groupField.name)).slice(0, LIMITS.maxNameLength), fields, records };
}

/** Create a cross-tab dataset suitable for heatmaps and matrix comparisons. */
export function pivotDataset(dataset: Dataset, rowFieldId: string, columnFieldId: string, measureFieldId: string, operation: Aggregation = "sum", name?: string): Dataset {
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
  if (columnLabels.length + 1 > LIMITS.maxFieldsPerDataset) throw new Error("This pivot creates " + columnLabels.length + " value columns. Reduce the number of categories to stay within the " + LIMITS.maxFieldsPerDataset + "-column limit.");
  const usedNames = new Set<string>([rowField.name.toLocaleLowerCase()]);
  const rowOutputId = newId("f");
  const outputFields: Field[] = [{ ...rowField, id: rowOutputId }];
  const columnIds = new Map<string, string>();
  for (const label of columnLabels) {
    const id = newId("f");
    columnIds.set(label, id);
    outputFields.push({ id, name: uniqueFieldName(label, usedNames), role: "measure", dataType: "number", unit: measureField.unit });
  }
  const records = rowLabels.map((row) => {
    const values: Record<string, CellValue> = { [rowOutputId]: row };
    for (const column of columnLabels) {
      const id = columnIds.get(column)!;
      values[id] = aggregate(cells.get(JSON.stringify([row, column])) ?? [], operation);
    }
    return { id: newId("r"), values };
  });
  return { id: newId("ds"), name: (name?.trim() || (dataset.name + " — pivot")).slice(0, LIMITS.maxNameLength), fields: outputFields, records };
}

function joinKey(value: CellValue | undefined): string | null {
  if (isEmpty(value)) return null;
  return typeof value === "number" ? "n:" + value : "s:" + value.trim().toLocaleLowerCase();
}

/** Left or inner equi-join. Duplicate keys are retained as multiple matching rows. */
export function joinDatasets(left: Dataset, right: Dataset, leftKeyId: string, rightKeyId: string, mode: JoinMode = "left", name?: string): Dataset {
  if (left.id === right.id) throw new Error("Choose a different dataset to join.");
  const leftKey = left.fields.find((field) => field.id === leftKeyId);
  const rightKey = right.fields.find((field) => field.id === rightKeyId);
  if (!leftKey || !rightKey || leftKey.role !== rightKey.role) throw new Error("Choose join columns with compatible category/measure roles.");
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
  const rightSourceFields = right.fields.filter((field) => field.id !== rightKeyId);
  const rightFields = rightSourceFields.map((field) => ({ ...field, id: newId("f"), name: uniqueFieldName(right.name + " · " + field.name, usedNames) }));
  if (leftFields.length + rightFields.length > LIMITS.maxFieldsPerDataset) throw new Error("The joined result would exceed the " + LIMITS.maxFieldsPerDataset + "-column limit.");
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
      if (records.length >= LIMITS.maxRecordsPerDataset) throw new Error("The joined result exceeds the " + LIMITS.maxRecordsPerDataset + "-row limit. Try filtering the source datasets first.");
      const values: Record<string, CellValue> = {};
      left.fields.forEach((field, i) => { values[leftFields[i].id] = leftRecord.values[field.id] ?? null; });
      rightSourceFields.forEach((field, i) => { values[rightFields[i].id] = match.values[field.id] ?? null; });
      records.push({ id: newId("r"), values });
    }
  }
  return { id: newId("ds"), name: (name?.trim() || (left.name + " + " + right.name)).slice(0, LIMITS.maxNameLength), fields: [...leftFields, ...rightFields], records };
}
