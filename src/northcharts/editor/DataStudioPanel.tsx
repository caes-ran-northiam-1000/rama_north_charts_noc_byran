import { useMemo, useState } from "react";
import type { ArtefactTypeId, CellValue, Dataset, ProjectDocument } from "@/data/types";
import { datasetQuality, profileDataset } from "@/data/profile";
import { analyseDataset } from "@/data/insights";
import { recommendCharts } from "@/data/recommendations";
import { addCalculatedColumn, fillMissing, removeDuplicateRows, removeEmptyRows, sortDataset, trimTextColumn } from "@/data/transform";
import { DataTable } from "./DataTable";

interface Props {
  dataset: Dataset;
  cellIssues: Map<string, string>;
  datasetIndex: number;
  onChange: (updater: (doc: ProjectDocument) => ProjectDocument, groupKey?: string) => void;
  onAddChart: (type: ArtefactTypeId) => void;
  onNotify: (message: string) => void;
}

type Tab = "table" | "profile" | "prepare";
const number = (value: number | null) => value === null ? "—" : new Intl.NumberFormat("en-US", { maximumFractionDigits: 3 }).format(value);

export function DataStudioPanel({ dataset, cellIssues, datasetIndex, onChange, onAddChart, onNotify }: Props) {
  const [tab, setTab] = useState<Tab>("table");
  const [fieldId, setFieldId] = useState(dataset.fields[0]?.id ?? "");
  const [replacement, setReplacement] = useState(dataset.fields[0]?.role === "measure" ? "0" : "Unknown");
  const [sortDirection, setSortDirection] = useState<"asc" | "desc">("asc");
  const [formulaName, setFormulaName] = useState("Calculated value");
  const [formula, setFormula] = useState("");
  const quality = useMemo(() => datasetQuality(dataset), [dataset]);
  const profiles = useMemo(() => profileDataset(dataset), [dataset]);
  const insights = useMemo(() => analyseDataset(dataset), [dataset]);
  const suggestions = useMemo(() => recommendCharts(dataset), [dataset]);
  const field = dataset.fields.find((candidate) => candidate.id === fieldId) ?? dataset.fields[0];

  const updateDataset = (updater: (current: Dataset) => Dataset, groupKey?: string) => onChange((document) => ({
    ...document,
    datasets: document.datasets.map((current, index) => index === datasetIndex ? updater(current) : current),
  }), groupKey);

  const applyTransform = (next: Dataset, message: string) => {
    if (next === dataset) { onNotify("No data needed changing."); return; }
    updateDataset(() => next, `data:${dataset.id}:prepare`);
    onNotify(message);
  };

  const runFillMissing = () => {
    if (!field) return;
    const raw: CellValue = field.role === "measure" ? (replacement.trim() === "" ? null : Number(replacement)) : replacement;
    if (field.role === "measure" && raw !== null && (typeof raw !== "number" || !Number.isFinite(raw))) {
      onNotify("Enter a valid number to fill missing numeric cells.");
      return;
    }
    const result = fillMissing(dataset, field.id, raw);
    if (!result.changed) return onNotify("There are no missing cells in this column.");
    applyTransform(result.dataset, result.description);
  };

  const runCalculatedColumn = () => {
    try {
      const next = addCalculatedColumn(dataset, formulaName, formula);
      updateDataset(() => next, `data:${dataset.id}:formula`);
      setFieldId(next.fields[next.fields.length - 1].id);
      setFormula("");
      onNotify(`Created calculated column “${formulaName.trim()}”. Missing or invalid source values are left blank.`);
    } catch (error) {
      onNotify(error instanceof Error ? error.message : "The formula could not be evaluated.");
    }
  };

  return <div className="data-studio">
    <div className="data-studio-tabs" role="tablist" aria-label="Dataset workspace">
      {([ ["table", "Data table"], ["profile", "Profile"], ["prepare", "Prepare"] ] as Array<[Tab, string]>).map(([id, label]) =>
        <button key={id} type="button" role="tab" aria-selected={tab === id} className={tab === id ? "data-studio-tab active" : "data-studio-tab"} onClick={() => setTab(id)}>{label}</button>
      )}
      <div className="data-studio-summary"><span>{quality.rows.toLocaleString()} rows</span><i/> <span>{quality.columns} columns</span><i/> <span>{quality.completeness.toFixed(1)}% complete</span></div>
    </div>

    {tab === "table" ? <DataTable dataset={dataset} cellIssues={cellIssues} onChange={onChange} datasetIndex={datasetIndex}/> : null}

    {tab === "profile" ? <div className="data-profile-view">
      <div className="data-quality-grid">
        <div><span>Rows</span><strong>{quality.rows.toLocaleString()}</strong></div>
        <div><span>Columns</span><strong>{quality.columns}</strong></div>
        <div><span>Missing cells</span><strong>{quality.missingCells.toLocaleString()}</strong></div>
        <div><span>Duplicate rows</span><strong>{quality.duplicateRows.toLocaleString()}</strong></div>
      </div>
      <div className="data-profile-list">
        {profiles.map((item) => <article className="data-profile-card" key={item.fieldId}>
          <div className="data-profile-heading"><strong>{item.fieldName}</strong><span>{item.fieldType}</span></div>
          {item.profile.kind === "numeric" ? <div className="data-profile-stats">
            <div><span>Valid</span><strong>{item.profile.profile.count}</strong></div><div><span>Missing</span><strong>{item.profile.profile.missing}</strong></div><div><span>Invalid</span><strong>{item.profile.profile.invalid}</strong></div><div><span>Distinct</span><strong>{item.profile.profile.distinct}</strong></div>
            <div><span>Min</span><strong>{number(item.profile.profile.min)}</strong></div><div><span>Q1</span><strong>{number(item.profile.profile.q1)}</strong></div><div><span>Median</span><strong>{number(item.profile.profile.median)}</strong></div><div><span>Mean</span><strong>{number(item.profile.profile.mean)}</strong></div><div><span>Q3</span><strong>{number(item.profile.profile.q3)}</strong></div><div><span>Max</span><strong>{number(item.profile.profile.max)}</strong></div><div><span>Std. dev.</span><strong>{number(item.profile.profile.standardDeviation)}</strong></div>
          </div> : <div className="data-profile-category">
            <div className="data-profile-stats"><div><span>Values</span><strong>{item.profile.profile.count}</strong></div><div><span>Missing</span><strong>{item.profile.profile.missing}</strong></div><div><span>Distinct</span><strong>{item.profile.profile.distinct}</strong></div></div>
            {item.profile.profile.topValues.length ? <ol>{item.profile.profile.topValues.map((value) => <li key={value.value}><span>{value.value}</span><b>{value.count}</b></li>)}</ol> : <p className="status">No populated values.</p>}
          </div>}
        </article>)}
      </div>
      <section className="data-insights" aria-labelledby="data-insights-heading">
        <div className="data-insights-heading"><div><strong id="data-insights-heading">What stands out</strong><span>Transparent checks from the current data</span></div><span>{insights.length} finding{insights.length === 1 ? "" : "s"}</span></div>
        <div className="data-insights-list">{insights.map((insight) => <article className={`data-insight ${insight.severity}`} key={insight.id}><span className="data-insight-mark" aria-hidden="true">{insight.severity === "warning" ? "!" : "i"}</span><div><strong>{insight.title}</strong><p>{insight.detail}</p></div></article>)}</div>
      </section>
    </div> : null}

    {tab === "prepare" ? <div className="data-prepare-view">
      <div className="data-quality-note"><strong>Prepare without losing control.</strong><span>Changes are part of project history and can be undone with the editor's Undo command.</span></div>
      <div className="data-prepare-grid">
        <section className="data-prepare-card">
          <h3>Row operations</h3>
          <p>Clean repeated and empty records in one step.</p>
          <div className="row">
            <button type="button" onClick={() => { const result = removeDuplicateRows(dataset); applyTransform(result.dataset, result.description); }}>Remove duplicates</button>
            <button type="button" onClick={() => { const result = removeEmptyRows(dataset); applyTransform(result.dataset, result.description); }}>Remove empty rows</button>
          </div>
        </section>
        <section className="data-prepare-card">
          <h3>Column operations</h3>
          <label className="field">Column<select value={field?.id ?? ""} onChange={(event) => { const next = dataset.fields.find((candidate) => candidate.id === event.target.value); setFieldId(event.target.value); setReplacement(next?.role === "measure" ? "0" : "Unknown"); }}>{dataset.fields.map((candidate) => <option value={candidate.id} key={candidate.id}>{candidate.name}</option>)}</select></label>
          <div className="row">
            <button type="button" onClick={() => { if (!field) return; const next = sortDataset(dataset, field.id, sortDirection); applyTransform(next, `Sorted rows by ${field.name} (${sortDirection === "asc" ? "ascending" : "descending"}).`); }}>Sort {sortDirection === "asc" ? "↑" : "↓"}</button>
            <button type="button" onClick={() => setSortDirection((direction) => direction === "asc" ? "desc" : "asc")}>Reverse order</button>
          </div>
          {field?.role === "category" ? <button type="button" onClick={() => { const result = trimTextColumn(dataset, field.id); applyTransform(result.dataset, result.description); }}>Trim and standardise text</button> : null}
          <label className="field">Fill missing cells<input value={replacement} onChange={(event) => setReplacement(event.target.value)} placeholder={field?.role === "measure" ? "0" : "Unknown"}/></label>
          <button type="button" onClick={runFillMissing}>Fill missing values</button>
        </section>
        <section className="data-prepare-card formula-card">
          <h3>Calculated column</h3>
          <p>Create a new numeric field using safe arithmetic expressions. Use square brackets around column names containing spaces.</p>
          <label className="field">New column name<input value={formulaName} onChange={(event) => setFormulaName(event.target.value)} maxLength={120}/></label>
          <label className="field">Formula<input value={formula} onChange={(event) => setFormula(event.target.value)} placeholder="[Revenue] - [Cost]"/></label>
          <div className="formula-help">Supported: <code>+</code> <code>−</code> <code>×</code> <code>÷</code> <code>^</code> and parentheses. Example: <code>([Revenue] - [Cost]) / [Revenue] * 100</code></div>
          <button type="button" className="primary" onClick={runCalculatedColumn} disabled={!formula.trim() || !formulaName.trim()}>Create column</button>
        </section>
      </div>
    </div> : null}

    {suggestions.length ? <div className="data-recommendations">
      <div className="data-recommendations-heading"><strong>Suggested visualisations</strong><span>Based on detected columns</span></div>
      <div className="data-recommendation-list">{suggestions.map((suggestion) => <button type="button" key={suggestion.type} className="data-recommendation" onClick={() => onAddChart(suggestion.type)}><span><strong>{suggestion.title}</strong><small>{suggestion.reason}</small></span><b>＋</b></button>)}</div>
    </div> : null}
  </div>;
}
