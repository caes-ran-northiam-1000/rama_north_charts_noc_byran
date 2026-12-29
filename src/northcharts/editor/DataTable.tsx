import { useId, useMemo, useState } from "react";
import type { CellValue, Dataset, FieldDataType, ProjectDocument } from "@/data/types";
import { LIMITS } from "@/data/limits";
import { newId } from "@/data/samples";
import { parseNumber } from "@/data/import/buildDataset";

interface Props {
  dataset: Dataset;
  /** Cell messages keyed by `${recordId}:${fieldId}`. */
  cellIssues: Map<string, string>;
  onChange: (updater: (doc: ProjectDocument) => ProjectDocument, groupKey?: string) => void;
  datasetIndex: number;
}

/** Converts typed text to a number when it is numeric; otherwise keeps the text so validation can explain it. */
export function parseCell(text: string): CellValue {
  const trimmed = text.trim();
  if (trimmed === "") return null;
  const numeric = parseNumber(trimmed);
  return numeric === null ? text : numeric;
}

export function DataTable({ dataset, cellIssues, onChange, datasetIndex }: Props) {
  const captionId = useId();
  const canAddRow = dataset.records.length < LIMITS.maxRecordsPerDataset;
  const [query, setQuery] = useState("");
  const [sortField, setSortField] = useState("");
  const [sortDirection, setSortDirection] = useState<"asc" | "desc">("asc");
  const visibleRecords = useMemo(() => {
    const needle = query.trim().toLocaleLowerCase();
    const filtered = needle ? dataset.records.filter((record) => dataset.fields.some((field) => String(record.values[field.id] ?? "").toLocaleLowerCase().includes(needle))) : [...dataset.records];
    if (!sortField) return filtered;
    const sign = sortDirection === "asc" ? 1 : -1;
    return filtered.sort((a, b) => {
      const left = a.values[sortField]; const right = b.values[sortField];
      const leftMissing = left === null || left === undefined || left === "";
      const rightMissing = right === null || right === undefined || right === "";
      if (leftMissing || rightMissing) return leftMissing === rightMissing ? 0 : leftMissing ? 1 : -1;
      if (typeof left === "number" && typeof right === "number") return (left - right) * sign;
      return String(left).localeCompare(String(right), "en-US", { numeric: true, sensitivity: "base" }) * sign;
    });
  }, [dataset, query, sortField, sortDirection]);

  const updateDataset = (fn: (ds: Dataset) => Dataset, groupKey?: string) =>
    onChange((doc) => {
      const datasets = doc.datasets.map((ds, i) => (i === datasetIndex ? fn(ds) : ds));
      return { ...doc, datasets };
    }, groupKey);

  const setCell = (recordId: string, fieldId: string, value: CellValue) =>
    updateDataset(
      (ds) => ({
        ...ds,
        records: ds.records.map((r) =>
          r.id === recordId ? { ...r, values: { ...r.values, [fieldId]: value } } : r,
        ),
      }),
      `cell:${recordId}:${fieldId}`,
    );

  const addRow = () =>
    updateDataset((ds) => ({
      ...ds,
      records: [
        ...ds.records,
        { id: newId("r"), values: Object.fromEntries(ds.fields.map((f) => [f.id, null])) },
      ],
    }));

  const removeRow = (recordId: string) =>
    updateDataset((ds) => ({ ...ds, records: ds.records.filter((r) => r.id !== recordId) }));

  const renameField = (fieldId: string, name: string) =>
    updateDataset(
      (ds) => ({
        ...ds,
        fields: ds.fields.map((f) => (f.id === fieldId ? { ...f, name } : f)),
      }),
      `field:${fieldId}`,
    );

  const changeDataType = (fieldId: string, dataType: FieldDataType) => updateDataset((ds) => ({
    ...ds,
    fields: ds.fields.map((field) => field.id === fieldId ? { ...field, dataType, role: dataType === "number" ? "measure" : "category" } : field),
    records: ds.records.map((record) => {
      const current = record.values[fieldId];
      const next = dataType === "number"
        ? parseCell(String(current ?? ""))
        : current === null || current === undefined || current === "" ? null : String(current);
      return { ...record, values: { ...record.values, [fieldId]: next } };
    }),
  }), `field:type:${fieldId}`);

  return (
    <section aria-labelledby={captionId}>
      <h3 id={captionId} style={{ margin: "0 0 8px", fontSize: "1rem" }}>
        {dataset.name}
      </h3>
      <div className="data-table-tools">
        <label className="data-table-search"><span>Find in data</span><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search all columns…"/></label>
        <label className="data-table-sort"><span>Sort view</span><select value={sortField} onChange={(event) => setSortField(event.target.value)}><option value="">Original order</option>{dataset.fields.map((field) => <option key={field.id} value={field.id}>{field.name}</option>)}</select></label>
        <button type="button" onClick={() => setSortDirection((direction) => direction === "asc" ? "desc" : "asc")} disabled={!sortField} title="Reverse sort direction">{sortDirection === "asc" ? "Ascending ↑" : "Descending ↓"}</button>
        <span className="status data-table-count">{visibleRecords.length} of {dataset.records.length} rows</span>
      </div>
      <div className="data-grid-wrap">
        <table className="data-grid">
          <thead>
            <tr>
              <th scope="col" aria-label="Row number">
                #
              </th>
              {dataset.fields.map((field) => (
                <th scope="col" key={field.id}>
                  <label style={{ display: "grid", gap: 2 }}>
                    <select aria-label={`Data type for ${field.name}`} value={field.dataType ?? (field.role === "measure" ? "number" : "text")} onChange={(event) => changeDataType(field.id, event.target.value as FieldDataType)}>
                      <option value="text">Text / category</option><option value="number">Number</option><option value="date">Date</option><option value="boolean">Boolean</option><option value="identifier">Identifier</option>
                    </select>
                    <input
                      value={field.name}
                      aria-label={`Column name for ${field.role} field`}
                      onChange={(event) => renameField(field.id, event.target.value)}
                      maxLength={LIMITS.maxNameLength}
                    />
                  </label>
                </th>
              ))}
              <th scope="col">
                <span className="status">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {visibleRecords.map((record) => {
              const index = dataset.records.findIndex((candidate) => candidate.id === record.id);
              return (
                <tr key={record.id}>
                  <td className="status">{index + 1}</td>
                  {dataset.fields.map((field) => {
                    const raw = record.values[field.id];
                    const text = raw === null || raw === undefined ? "" : String(raw);
                    const problem = cellIssues.get(`${record.id}:${field.id}`);
                    return (
                      <td key={field.id}>
                        <input
                          value={text}
                          inputMode={field.role === "measure" ? "decimal" : "text"}
                          aria-label={`${field.name}, row ${index + 1}`}
                          aria-invalid={problem !== undefined}
                          title={problem}
                          maxLength={LIMITS.maxCellTextLength}
                          onChange={(event) => setCell(record.id, field.id, parseCell(event.target.value))}
                        />
                      </td>
                    );
                  })}
                  <td>
                    <button
                      type="button"
                      className="danger"
                      aria-label={`Delete row ${index + 1}`}
                      onClick={() => removeRow(record.id)}
                    >
                      Delete
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className="row" style={{ marginTop: 10 }}>
        <button type="button" onClick={addRow} disabled={!canAddRow}>
          ＋ Add row
        </button>
        {!canAddRow ? <span className="status">The row limit of {LIMITS.maxRecordsPerDataset} is reached.</span> : null}
      </div>
    </section>
  );
}
