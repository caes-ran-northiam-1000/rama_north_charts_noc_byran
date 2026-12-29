import { LIMITS } from "../limits";
import { newId } from "../samples";
import type { CellValue, Dataset, Field } from "../types";
import { inferField } from "../inference";
import { parseDelimited, type Delimiter } from "./parseDelimited";

export interface ImportResult {
  dataset: Dataset | null;
  /** Problems that stop the import. */
  errors: string[];
  /** Notes the user should see, such as columns that were treated as labels. */
  warnings: string[];
  /** The first rows as they will be imported, for the preview. */
  preview: CellValue[][];
  headers: string[];
  delimiter: Delimiter;
}

/** Parses a number that is written the way spreadsheets write it. */
export function parseNumber(raw: string): number | null {
  let cleaned = raw.trim().replace(/[\u2212\uFE63\uFF0D]/g, "-");
  if (cleaned === "") return null;
  // Currency symbols and separated ISO codes are presentation, not part of the value.
  cleaned = cleaned.replace(/\p{Sc}/gu, "").replace(/^(?:USD|EUR|GBP|JPY|CNY|INR|NPR|CAD|AUD|CHF|SGD|HKD|NZD|SEK|NOK|DKK|PLN|TRY|ZAR|AED|SAR|KRW|THB|IDR|MYR|PHP|BRL|MXN|RUB|UAH)(?=\s|[0-9(])\s*/i, "").replace(/\s+(?:USD|EUR|GBP|JPY|CNY|INR|NPR|CAD|AUD|CHF|SGD|HKD|NZD|SEK|NOK|DKK|PLN|TRY|ZAR|AED|SAR|KRW|THB|IDR|MYR|PHP|BRL|MXN|RUB|UAH)$/i, "").trim();
  let negative = false;
  if (cleaned.startsWith("(") && cleaned.endsWith(")")) {
    negative = true;
    cleaned = cleaned.slice(1, -1).trim().replace(/^[-+]/, "");
  }
  cleaned = cleaned.replace(/[\s\u00a0\u202f]/g, "").replace(/%$/, "");
  if (cleaned === "") return null;

  // "1.234,5" (European) and "1,234.5" (English): the last separator is decimal.
  let normalised = cleaned;
  const lastComma = cleaned.lastIndexOf(",");
  const lastDot = cleaned.lastIndexOf(".");
  if (lastComma > lastDot) normalised = cleaned.replace(/\./g, "").replace(",", ".");
  else normalised = cleaned.replace(/,/g, "");
  if (!/^[-+]?(\d+\.?\d*|\.\d+)$/.test(normalised)) return null;
  const value = Number(normalised) * (negative ? -1 : 1);
  return Number.isFinite(value) ? value : null;
}

/**
 * A column is a number column when most of its non-empty cells parse as numbers.
 * A few stray entries such as "n/a" do not turn the whole column into labels;
 * those cells are kept as text and flagged by validation so the user can fix them.
 */
export const NUMERIC_COLUMN_THRESHOLD = 0.8;

function uniqueHeaders(rawHeaders: readonly string[]): string[] {
  const seen = new Set<string>();
  return rawHeaders.map((raw, index) => {
    const base = raw.trim() || `Column ${index + 1}`;
    let candidate = base.slice(0, LIMITS.maxNameLength);
    let suffix = 2;
    while (seen.has(candidate.toLowerCase())) {
      const ending = ` (${suffix++})`;
      candidate = `${base.slice(0, Math.max(1, LIMITS.maxNameLength - ending.length))}${ending}`;
    }
    seen.add(candidate.toLowerCase());
    return candidate;
  });
}

export function isNumericColumn(cells: string[]): boolean {
  const filled = cells.filter((c) => c.trim() !== "");
  if (filled.length === 0) return false;
  const numeric = filled.filter((c) => parseNumber(c) !== null).length;
  return numeric / filled.length >= NUMERIC_COLUMN_THRESHOLD;
}

/**
 * Turns pasted or uploaded text into a dataset. The first row is the header.
 * The first column becomes the label (category) field; other numeric columns become measures.
 */
export function buildDatasetFromText(text: string, name: string, delimiter?: Delimiter): ImportResult {
  const rows = parseDelimited(text, delimiter);
  const errors: string[] = [];
  const warnings: string[] = [];
  const empty = { dataset: null, errors, warnings, preview: [], headers: [], delimiter: delimiter ?? ","} as ImportResult;

  if (rows.length < 2) {
    errors.push("Paste a header row and at least one data row.");
    return empty;
  }

  const [headerRow, ...bodyRows] = rows;
  const width = headerRow.length;
  if (width < 2) {
    errors.push("The data needs at least two columns: a label column and a number column.");
    return empty;
  }
  if (width > LIMITS.maxFieldsPerDataset) {
    errors.push(`A dataset can have at most ${LIMITS.maxFieldsPerDataset} columns.`);
    return empty;
  }
  if (bodyRows.length > LIMITS.maxRecordsPerDataset) {
    errors.push(`A dataset can have at most ${LIMITS.maxRecordsPerDataset} rows. This file has ${bodyRows.length}.`);
    return empty;
  }

  const ragged = bodyRows.filter((r) => r.length !== width).length;
  if (ragged > 0) {
    warnings.push(`${ragged} row(s) had a different number of columns. Missing cells are left empty; extra cells are ignored.`);
  }

  const headers = uniqueHeaders(headerRow);
  const columnCells = headers.map((_, col) => bodyRows.map((r) => r[col] ?? ""));

  const fields: Field[] = headers.map((header, col) => {
    const inferred = inferField(header, columnCells[col], col);
    // The first column is the default row label even when it contains numbers.
    const dataType = col === 0 && inferred.dataType === "number" ? "identifier" : inferred.dataType;
    return { id: newId("f"), name: header, role: inferred.role, dataType };
  });
  if (!fields.some((f) => f.role === "measure")) {
    errors.push("No column contains numbers. Check the data, or use a number column such as Revenue or Count.");
  }
  const nonNumeric = fields.filter((f, i) => i > 0 && f.role === "category").map((f) => f.name);
  if (nonNumeric.length > 0) {
    warnings.push(`Treated as labels, not numbers: ${nonNumeric.join(", ")}.`);
  }

  const records = bodyRows.map((row) => ({
    id: newId("r"),
    values: Object.fromEntries(
      fields.map((field, col) => {
        const raw = row[col] ?? "";
        if (field.role === "measure") {
          const parsed = parseNumber(raw);
          return [field.id, parsed ?? (raw.trim() === "" ? null : raw.trim())];
        }
        return [field.id, raw.trim() === "" ? null : raw.trim()];
      }),
    ),
  }));

  const preview: CellValue[][] = records
    .slice(0, 5)
    .map((record) => fields.map((field) => record.values[field.id] ?? null));

  if (errors.length > 0) return { ...empty, warnings, headers, delimiter: delimiter ?? ",", preview };

  return {
    dataset: { id: newId("ds"), name: name.trim() || "Imported data", fields, records },
    errors,
    warnings,
    preview,
    headers,
    delimiter: delimiter ?? ",",
  };
}


/**
 * Flatten nested object paths to dotted headers. Arrays remain JSON text so
 * their original order and structure are not silently discarded.
 */
function flattenJsonObject(source: Record<string, unknown>): Record<string, unknown> {
  const output: Record<string, unknown> = {};
  const visit = (value: unknown, path: string) => {
    if (value !== null && typeof value === "object" && !Array.isArray(value)) {
      const entries = Object.entries(value as Record<string, unknown>);
      if (entries.length === 0 && path) output[path] = "{}";
      for (const [key, child] of entries) visit(child, path ? path + "." + key : key);
      return;
    }
    if (path) output[path] = Array.isArray(value) ? JSON.stringify(value) : value;
  };
  for (const [key, value] of Object.entries(source)) visit(value, key);
  return output;
}

/** Imports an array of objects. Nested objects become dotted columns; arrays are retained as JSON text. */
export function buildDatasetFromJson(source: string, name: string): ImportResult {
  const empty: ImportResult = { dataset: null, errors: [], warnings: [], preview: [], headers: [], delimiter: "," };
  let parsed: unknown;
  try { parsed = JSON.parse(source); }
  catch (error) {
    return { ...empty, errors: [error instanceof Error ? "Invalid JSON: " + error.message : "The JSON file is not valid."] };
  }
  if (!Array.isArray(parsed) || parsed.length === 0 || !parsed.every((row) => row !== null && typeof row === "object" && !Array.isArray(row))) {
    return { ...empty, errors: ["JSON import expects a non-empty array of objects, with one object per row."] };
  }
  if (parsed.length > LIMITS.maxRecordsPerDataset) {
    return { ...empty, errors: ["A dataset can have at most " + LIMITS.maxRecordsPerDataset + " rows. This file has " + parsed.length + "."] };
  }
  const originalObjects = parsed as Array<Record<string, unknown>>;
  const objects = originalObjects.map(flattenJsonObject);
  const sourceHeaders = [...new Set(objects.flatMap((row) => Object.keys(row)))];
  if (sourceHeaders.length > LIMITS.maxFieldsPerDataset) {
    return { ...empty, errors: ["A dataset can have at most " + LIMITS.maxFieldsPerDataset + " columns. This file has " + sourceHeaders.length + "."] };
  }
  const headers = uniqueHeaders(sourceHeaders);
  if (headers.length < 2) return { ...empty, errors: ["The JSON data needs at least two fields: a label and a number."] };

  const warnings: string[] = [];
  if (objects.some((row) => Object.keys(row).length !== sourceHeaders.length)) {
    warnings.push("Rows with missing properties are imported with blank cells.");
  }
  if (originalObjects.some((row) => Object.values(row).some((value) => value !== null && typeof value === "object"))) {
    warnings.push("Nested objects were flattened into dotted column names. Arrays were preserved as JSON text.");
  }

  const columns = sourceHeaders.map((header) => objects.map((row) => row[header]));
  const fields: Field[] = headers.map((header, index) => {
    const inferred = inferField(header, columns[index], index);
    const dataType = index === 0 && inferred.dataType === "number" ? "identifier" : inferred.dataType;
    return { id: newId("f"), name: header.slice(0, LIMITS.maxNameLength), role: inferred.role, dataType };
  });
  const records = objects.map((row) => ({
    id: newId("r"),
    values: Object.fromEntries(fields.map((field, index) => {
      const raw = row[sourceHeaders[index]];
      if (raw === null || raw === undefined || raw === "") return [field.id, null];
      if (typeof raw === "number" && Number.isFinite(raw)) return [field.id, raw];
      if (typeof raw === "boolean") return [field.id, raw ? "true" : "false"];
      if (field.role === "measure") {
        const parsedNumber = typeof raw === "string" ? parseNumber(raw) : null;
        return [field.id, parsedNumber ?? String(raw).slice(0, LIMITS.maxCellTextLength)];
      }
      return [field.id, String(raw).slice(0, LIMITS.maxCellTextLength)];
    })),
  }));
  if (!fields.some((field) => field.role === "measure")) {
    return { ...empty, errors: ["No numeric field was detected. Add a number column before importing this dataset."], headers, warnings };
  }
  const preview = records.slice(0, 5).map((record) => fields.map((field) => record.values[field.id] ?? null));
  return {
    dataset: { id: newId("ds"), name: name.trim() || "Imported data", fields, records },
    errors: [], warnings, preview, headers, delimiter: ",",
  };
}

/** Imports newline-delimited JSON objects and reports the exact malformed line. */
export function buildDatasetFromJsonLines(source: string, name: string): ImportResult {
  const lines = source.split(/\r?\n/).filter((line) => line.trim() !== "");
  if (lines.length === 0) {
    return { dataset: null, errors: ["Add one JSON object per line."], warnings: [], preview: [], headers: [], delimiter: "," };
  }
  const objects: Record<string, unknown>[] = [];
  for (let index = 0; index < lines.length; index += 1) {
    let value: unknown;
    try { value = JSON.parse(lines[index]); }
    catch (error) {
      return {
        dataset: null,
        errors: ["Invalid JSON on line " + (index + 1) + ": " + (error instanceof Error ? error.message : "parse error")],
        warnings: [], preview: [], headers: [], delimiter: ",",
      };
    }
    if (!value || typeof value !== "object" || Array.isArray(value)) {
      return {
        dataset: null,
        errors: ["Line " + (index + 1) + " must contain one JSON object."],
        warnings: [], preview: [], headers: [], delimiter: ",",
      };
    }
    objects.push(value as Record<string, unknown>);
  }
  const result = buildDatasetFromJson(JSON.stringify(objects), name);
  return { ...result, warnings: ["Imported " + objects.length + " JSON Lines records.", ...result.warnings] };
}
