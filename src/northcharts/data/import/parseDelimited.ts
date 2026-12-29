/**
 * Parses CSV, TSV, or text copied from a spreadsheet.
 *
 * Handles quoted fields with embedded delimiters, escaped quotes and newlines,
 * CRLF/LF line endings, a UTF-8 byte-order mark, and blank lines. Malformed
 * quote placement is rejected rather than silently turning data into new cells.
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
    const consistent = counts.every((count) => count === counts[0]) ? 1 : 0;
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
  for (let index = 0; index < line.length; index += 1) {
    if (line[index] === '"') {
      if (inQuotes && line[index + 1] === '"') index += 1;
      else inQuotes = !inQuotes;
    } else if (line[index] === delimiter && !inQuotes) {
      count += 1;
    }
  }
  return count;
}

export function parseDelimited(text: string, delimiter: Delimiter = detectDelimiter(text)): string[][] {
  const source = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;
  let quoteClosed = false;

  const finishField = () => {
    row.push(field);
    field = "";
    quoteClosed = false;
  };
  const finishRow = () => {
    finishField();
    rows.push(row);
    row = [];
  };

  for (let index = 0; index < source.length; index += 1) {
    const character = source[index];
    if (inQuotes) {
      if (character === '"') {
        if (source[index + 1] === '"') {
          field += '"';
          index += 1;
        } else {
          inQuotes = false;
          quoteClosed = true;
        }
      } else {
        field += character;
      }
      continue;
    }

    if (quoteClosed) {
      if (character === delimiter) {
        finishField();
      } else if (character === "\n" || character === "\r") {
        if (character === "\r" && source[index + 1] === "\n") index += 1;
        finishRow();
      } else if (/\s/.test(character)) {
        continue;
      } else {
        throw new Error("Unexpected text after a quoted field. Put the delimiter or a line break after the closing quote.");
      }
      continue;
    }

    if (character === '"') {
      if (field.length !== 0) {
        throw new Error("A quote appeared inside an unquoted field. Wrap the entire field in quotes or remove the stray quote.");
      }
      inQuotes = true;
    } else if (character === delimiter) {
      finishField();
    } else if (character === "\n" || character === "\r") {
      if (character === "\r" && source[index + 1] === "\n") index += 1;
      finishRow();
    } else {
      field += character;
    }
  }

  if (inQuotes) {
    throw new Error("The data contains an unclosed quoted field. Check that every opening quote has a matching closing quote.");
  }
  if (field !== "" || row.length > 0 || quoteClosed) {
    finishField();
    rows.push(row);
  }
  return rows.filter((items) => !(items.length === 1 && items[0].trim() === ""));
}
