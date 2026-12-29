/**
 * Parses CSV, TSV, or text copied from a spreadsheet (tab-separated).
 *
 * Handles quoted fields with embedded delimiters, quotes and newlines (RFC 4180),
 * CRLF and LF line endings, a UTF-8 byte-order mark, and blank lines.
 */
export type Delimiter = "," | "\t" | ";";

export function detectDelimiter(text: string): Delimiter {
  const firstLines = text.split(/\r?\n/).slice(0, 5).filter((line) => line.trim() !== "");
  const candidates: Delimiter[] = ["\t", ",", ";"];
  let best: Delimiter = ",";
  let bestScore = -1;
  for (const candidate of candidates) {
    const counts = firstLines.map((line) => countOutsideQuotes(line, candidate));
    if (counts.length === 0 || counts[0] === 0) continue;
    const consistent = counts.every((c) => c === counts[0]) ? 1 : 0;
    const score = counts[0] * 10 + consistent;
    if (score > bestScore) {
      best = candidate;
      bestScore = score;
    }
  }
  return best;
}

function countOutsideQuotes(line: string, delimiter: string): number {
  let inQuotes = false;
  let count = 0;
  for (const ch of line) {
    if (ch === '"') inQuotes = !inQuotes;
    else if (ch === delimiter && !inQuotes) count += 1;
  }
  return count;
}

export function parseDelimited(text: string, delimiter: Delimiter = detectDelimiter(text)): string[][] {
  const source = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < source.length; i += 1) {
    const ch = source[i];
    if (inQuotes) {
      if (ch === '"') {
        if (source[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(field);
      field = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && source[i + 1] === "\n") i += 1;
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else {
      field += ch;
    }
  }
  if (inQuotes) {
    throw new Error("The data contains an unclosed quoted field. Check that every opening quote has a matching closing quote.");
  }
  if (field !== "" || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((r) => !(r.length === 1 && r[0].trim() === ""));
}
