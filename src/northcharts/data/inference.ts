import type { FieldDataType, FieldRole } from "./types";

const DATE_PATTERN = /^\d{4}[-/]\d{1,2}[-/]\d{1,2}(?:[T\s].*)?$|^\d{1,2}[-/]\d{1,2}[-/]\d{2,4}$/;
const IDENTIFIER_HEADER = /(^|[_\s-])(id|identifier|uuid|code|postal|zip|sku|account|customer\s*no)([_\s-]|$)/i;

function isNumeric(value: unknown): boolean {
  if (typeof value === "number") return Number.isFinite(value);
  const cleaned = String(value).trim().replace(/[\s\u00a0]/g, "").replace(/%$/, "");
  if (!cleaned) return false;
  const comma = cleaned.lastIndexOf(",");
  const dot = cleaned.lastIndexOf(".");
  const normalised = comma > dot ? cleaned.replace(/\./g, "").replace(",", ".") : cleaned.replace(/,/g, "");
  return /^[-+]?(?:\d+\.?\d*|\.\d+)$/.test(normalised) && Number.isFinite(Number(normalised));
}

export function inferFieldDataType(name: string, values: readonly unknown[]): FieldDataType {
  if (IDENTIFIER_HEADER.test(name)) return "identifier";
  const filled = values.filter((value) => value !== null && value !== undefined && String(value).trim() !== "");
  if (filled.length === 0) return "text";
  const normalised = filled.map((value) => String(value).trim().toLowerCase());
  if (normalised.every((value) => ["true", "false", "yes", "no"].includes(value))) return "boolean";
  const numeric = filled.filter(isNumeric).length;
  if (numeric / filled.length >= 0.8) return "number";
  const dates = filled.filter((value) => DATE_PATTERN.test(String(value).trim()) && Number.isFinite(Date.parse(String(value)))).length;
  if (dates / filled.length >= 0.8) return "date";
  return "text";
}

export function roleForDataType(type: FieldDataType, columnIndex: number): FieldRole {
  return type === "number" && columnIndex > 0 ? "measure" : "category";
}

export function inferField(name: string, values: readonly unknown[], columnIndex: number): { dataType: FieldDataType; role: FieldRole } {
  const dataType = inferFieldDataType(name, values);
  return { dataType, role: roleForDataType(dataType, columnIndex) };
}
