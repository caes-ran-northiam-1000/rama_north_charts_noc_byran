import { useState } from "react";
import { buildDatasetFromJson, buildDatasetFromJsonLines, buildDatasetFromText, type ImportResult } from "@/data/import/buildDataset";
import type { Dataset } from "@/data/types";
import { LIMITS } from "@/data/limits";

interface Props {
  onImport: (dataset: Dataset) => void;
  onClose: () => void;
}

const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

/** Paste or upload tabular data, see a preview, then create a dataset. */
export function ImportPanel({ onImport, onClose }: Props) {
  const [text, setText] = useState("");
  const [name, setName] = useState("");
  const [result, setResult] = useState<ImportResult | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);

  const analyse = (source: string, format: "delimited" | "json" | "jsonl" = "delimited") => {
    setText(source);
    setFileError(null);
    if (!source.trim()) {
      setResult(null);
      return;
    }
    try {
      setResult(format === "json" ? buildDatasetFromJson(source, name) : format === "jsonl" ? buildDatasetFromJsonLines(source, name) : buildDatasetFromText(source, name));
    } catch (error) {
      setResult(null);
      setFileError(error instanceof Error ? error.message : "The data could not be parsed.");
    }
  };

  const onFile = async (file: File | undefined) => {
    setFileError(null);
    if (!file) return;
    if (file.size > MAX_UPLOAD_BYTES) {
      setFileError("This file is larger than 10 MB. Split it into smaller files.");
      return;
    }
    try {
      const content = await file.text();
      const fileName = file.name.toLocaleLowerCase();
      if (!name.trim()) setName(file.name.replace(/\.[^.]+$/, ""));
      const format = fileName.endsWith(".jsonl") || fileName.endsWith(".ndjson") ? "jsonl" : fileName.endsWith(".json") ? "json" : "delimited";
      analyse(content, format);
    } catch {
      setFileError("The selected file could not be read.");
      setResult(null);
    }
  };

  const confirm = () => {
    if (result?.dataset) {
      onImport({ ...result.dataset, name: name.trim() || result.dataset.name });
    }
  };

  return (
    <section className="card stack" aria-labelledby="import-heading" style={{ margin: "12px 16px 0" }}>
      <div className="row" style={{ justifyContent: "space-between" }}>
        <h2 id="import-heading" style={{ margin: 0, fontSize: "1.05rem" }}>
          Import data
        </h2>
        <button type="button" className="text-close-button" onClick={onClose}>
          Close.
        </button>
      </div>
      <p className="status" style={{ margin: 0 }}>
Paste spreadsheet data or import CSV, TSV, JSON arrays, or JSON Lines (.jsonl / .ndjson). Nested JSON objects become dotted columns; arrays remain JSON text. The first row of delimited data must contain column names.
      </p>
      <div className="row">
        <label className="field" style={{ flex: 1 }}>
          Dataset name
          <input value={name} maxLength={LIMITS.maxNameLength} onChange={(e) => setName(e.target.value)} />
        </label>
        <label className="field">
          File
          <input
            type="file"
            accept=".csv,.tsv,.txt,.json,.jsonl,.ndjson,text/csv,text/tab-separated-values,text/plain,application/json"
            onChange={(e) => void onFile(e.target.files?.[0])}
          />
        </label>
      </div>
      {fileError ? <p className="field-error" role="alert">{fileError}</p> : null}
      <label className="field">
        Pasted data
        <textarea
          rows={6}
          value={text}
          placeholder={"Product\tRevenue\nA\t45\nB\t30"}
          onChange={(e) => { const value = e.target.value; const trimmed = value.trimStart(); const format = trimmed.startsWith("[") ? "json" : trimmed.startsWith("{") ? "jsonl" : "delimited"; analyse(value, format); }}
          style={{ fontFamily: "ui-monospace, Menlo, Consolas, monospace" }}
        />
      </label>

      {result && result.errors.length > 0 ? (
        <ul className="issues" role="alert">
          {result.errors.map((error) => (
            <li key={error}>{error}</li>
          ))}
        </ul>
      ) : null}
      {result && result.warnings.length > 0 ? (
        <ul className="issues warning" aria-label="Import notes">
          {result.warnings.map((warning) => (
            <li key={warning}>{warning}</li>
          ))}
        </ul>
      ) : null}

      {result && result.dataset && result.preview.length > 0 ? (
        <div>
          <p className="status" style={{ margin: "0 0 6px" }}>
            Preview: {result.dataset.records.length} rows, {result.dataset.fields.length} columns
          </p>
          <div style={{ overflow: "auto" }}>
            <table className="data-grid">
              <caption className="status" style={{ textAlign: "left" }}>
                First rows as they will be imported
              </caption>
              <thead>
                <tr>
                  {result.dataset.fields.map((field) => (
                    <th key={field.id} scope="col">
                      {field.name}
                      <span className="status"> ({field.dataType ?? (field.role === "measure" ? "number" : "text")})</span>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {result.preview.map((row, i) => (
                  <tr key={i}>
                    {row.map((cell, j) => (
                      <td key={j}>{cell === null ? "" : String(cell)}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}

      <div className="row" style={{ justifyContent: "flex-end" }}>
        <button type="button" className="primary" onClick={confirm} disabled={!result?.dataset}>
          Create dataset
        </button>
      </div>
    </section>
  );
}
