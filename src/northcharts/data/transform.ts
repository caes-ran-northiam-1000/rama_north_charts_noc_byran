import type { CellValue, Dataset } from "./types";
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
