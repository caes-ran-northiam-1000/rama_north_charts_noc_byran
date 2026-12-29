import { useEffect, useMemo, useState } from "react";
import type { ArtefactTypeId, CellValue, Dataset, ProjectDocument } from "@/data/types";
import { newId } from "@/data/samples";
import { datasetQuality, profileDataset } from "@/data/profile";
import { analyseDataset } from "@/data/insights";
import { recommendCharts } from "@/data/recommendations";
import { addCalculatedColumn, fillMissing, removeDuplicateRows, removeEmptyRows, sortDataset, trimTextColumn } from "@/data/transform";
import { aggregateDataset, filterDataset, joinDatasets, pivotDataset, type Aggregation, type FilterOperator, type JoinMode } from "@/data/queryEngine";
import { DataTable } from "./DataTable";

interface Props {
  dataset: Dataset;
  datasets: Dataset[];
  cellIssues: Map<string, string>;
  datasetIndex: number;
  onChange: (updater: (doc: ProjectDocument) => ProjectDocument, groupKey?: string) => void;
  onAddChart: (type: ArtefactTypeId) => void;
  onCreateDataset: (dataset: Dataset) => void;
  onNotify: (message: string) => void;
}

type Tab = "table" | "profile" | "prepare" | "query";
const number = (value: number | null) => value === null ? "—" : new Intl.NumberFormat("en-US", { maximumFractionDigits: 3 }).format(value);

export function DataStudioPanel({ dataset, datasets, cellIssues, datasetIndex, onChange, onAddChart, onCreateDataset, onNotify }: Props) {
  const [tab, setTab] = useState<Tab>("table");
  const [fieldId, setFieldId] = useState(dataset.fields[0]?.id ?? "");
  const [replacement, setReplacement] = useState(dataset.fields[0]?.role === "measure" ? "0" : "Unknown");
  const [sortDirection, setSortDirection] = useState<"asc" | "desc">("asc");
  const [formulaName, setFormulaName] = useState("Calculated value");
  const [formula, setFormula] = useState("");
  const [filterFieldId, setFilterFieldId] = useState(dataset.fields[0]?.id ?? "");
  const [filterOperator, setFilterOperator] = useState<FilterOperator>("equals");
  const [filterValue, setFilterValue] = useState("");
  const [groupFieldId, setGroupFieldId] = useState(dataset.fields.find((item) => item.role === "category")?.id ?? "");
  const [summaryMeasureId, setSummaryMeasureId] = useState(dataset.fields.find((item) => item.role === "measure")?.id ?? "");
  const [aggregation, setAggregation] = useState<Aggregation>("sum");
  const [pivotRowId, setPivotRowId] = useState(dataset.fields.find((item) => item.role === "category")?.id ?? "");
  const [pivotColumnId, setPivotColumnId] = useState(dataset.fields.filter((item) => item.role === "category")[1]?.id ?? "");
  const [pivotMeasureId, setPivotMeasureId] = useState(dataset.fields.find((item) => item.role === "measure")?.id ?? "");
  const [joinDatasetId, setJoinDatasetId] = useState(datasets.find((item) => item.id !== dataset.id)?.id ?? "");
  const [joinLeftKeyId, setJoinLeftKeyId] = useState(dataset.fields[0]?.id ?? "");
  const [joinRightKeyId, setJoinRightKeyId] = useState("");
  const [joinMode, setJoinMode] = useState<JoinMode>("left");
  const [derivedName, setDerivedName] = useState(dataset.name + " — filtered");
  const quality = useMemo(() => datasetQuality(dataset), [dataset]);
  const profiles = useMemo(() => profileDataset(dataset), [dataset]);
  const insights = useMemo(() => analyseDataset(dataset), [dataset]);
  const suggestions = useMemo(() => recommendCharts(dataset), [dataset]);
  const field = dataset.fields.find((candidate) => candidate.id === fieldId) ?? dataset.fields[0];
  useEffect(() => {
    const categories = dataset.fields.filter((item) => item.role === "category");
    const measures = dataset.fields.filter((item) => item.role === "measure");
    setFieldId(dataset.fields[0]?.id ?? "");
    setReplacement(dataset.fields[0]?.role === "measure" ? "0" : "Unknown");
    setFilterFieldId(dataset.fields[0]?.id ?? "");
    setFilterValue("");
    setGroupFieldId(categories[0]?.id ?? "");
    setSummaryMeasureId(measures[0]?.id ?? "");
    setPivotRowId(categories[0]?.id ?? "");
    setPivotColumnId(categories[1]?.id ?? "");
    setPivotMeasureId(measures[0]?.id ?? "");
    setJoinLeftKeyId(dataset.fields[0]?.id ?? "");
    setJoinDatasetId(datasets.find((item) => item.id !== dataset.id)?.id ?? "");
    setJoinRightKeyId("");
    setDerivedName(dataset.name + " — filtered");
  }, [dataset.id]);
  const categoryFields = dataset.fields.filter((item) => item.role === "category");
  const measureFields = dataset.fields.filter((item) => item.role === "measure");
  const otherDatasets = datasets.filter((item) => item.id !== dataset.id);
  const joinDataset = otherDatasets.find((item) => item.id === joinDatasetId) ?? otherDatasets[0];
  const compatibleJoinFields = joinDataset
    ? joinDataset.fields.filter((item) => dataset.fields.find((candidate) => candidate.id === joinLeftKeyId)?.role === item.role)
    : [];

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

  const runFilter = (asCopy: boolean) => {
    const result = filterDataset(dataset, [{ fieldId: filterFieldId, operator: filterOperator, value: filterValue }]);
    if (result === dataset) {
      onNotify("This filter did not change the dataset. Check the field and condition.");
      return;
    }
    if (asCopy) {
      onCreateDataset({ ...result, id: newId("ds"), name: derivedName.trim() || dataset.name + " — filtered" });
      return;
    }
    applyTransform(result, "Filtered dataset to " + result.records.length + " matching rows.");
  };

  const runAggregate = () => {
    try {
      const next = aggregateDataset(dataset, groupFieldId, summaryMeasureId, aggregation);
      onCreateDataset(next);
    } catch (error) {
      onNotify(error instanceof Error ? error.message : "The grouped summary could not be created.");
    }
  };

  const runPivot = () => {
    try {
      const next = pivotDataset(dataset, pivotRowId, pivotColumnId, pivotMeasureId, aggregation === "count" ? "count" : aggregation);
      onCreateDataset(next);
    } catch (error) {
      onNotify(error instanceof Error ? error.message : "The pivot could not be created.");
    }
  };

  const runJoin = () => {
    if (!joinDataset) return onNotify("Add or import another dataset before joining.");
    try {
      const next = joinDatasets(dataset, joinDataset, joinLeftKeyId, joinRightKeyId, joinMode);
      onCreateDataset(next);
    } catch (error) {
      onNotify(error instanceof Error ? error.message : "The datasets could not be joined.");
    }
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
      {([ ["table", "Data table"], ["profile", "Profile"], ["prepare", "Prepare"], ["query", "Query lab"] ] as Array<[Tab, string]>).map(([id, label]) =>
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

    {tab === "query" ? <div className="data-query-view">
      <div className="data-quality-note"><strong>Build a new view of your data.</strong><span>Filters can be applied to this dataset or saved as a separate copy. Summaries, pivots and joins create new datasets, leaving the source untouched.</span></div>
      <div className="data-query-grid">
        <section className="data-prepare-card">
          <h3>Filter rows</h3>
          <p>Keep records matching a condition. Multiple edits remain undoable.</p>
          <label className="field">Column<select value={filterFieldId} onChange={(event) => setFilterFieldId(event.target.value)}>{dataset.fields.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
          <label className="field">Condition<select value={filterOperator} onChange={(event) => setFilterOperator(event.target.value as FilterOperator)}>
            <option value="equals">Equals</option><option value="not-equals">Does not equal</option><option value="contains">Contains</option><option value="starts-with">Starts with</option><option value="greater-than">Greater than</option><option value="less-than">Less than</option><option value="is-empty">Is empty</option><option value="is-not-empty">Is not empty</option>
          </select></label>
          {filterOperator !== "is-empty" && filterOperator !== "is-not-empty" ? <label className="field">Value<input value={filterValue} onChange={(event) => setFilterValue(event.target.value)} placeholder="Enter a match value"/></label> : null}
          <label className="field">Filtered copy name<input value={derivedName} onChange={(event) => setDerivedName(event.target.value)} maxLength={120}/></label>
          <div className="row"><button type="button" onClick={() => runFilter(false)}>Apply to current</button><button type="button" className="primary" onClick={() => runFilter(true)}>Create filtered copy</button></div>
        </section>
        <section className="data-prepare-card">
          <h3>Group and summarise</h3>
          <p>Aggregate numeric values by a category to create a compact summary dataset.</p>
          <label className="field">Group by<select value={groupFieldId} onChange={(event) => setGroupFieldId(event.target.value)}>{categoryFields.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
          <label className="field">Measure<select value={summaryMeasureId} onChange={(event) => setSummaryMeasureId(event.target.value)}>{measureFields.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
          <label className="field">Aggregation<select value={aggregation} onChange={(event) => setAggregation(event.target.value as Aggregation)}><option value="sum">Sum</option><option value="mean">Average</option><option value="median">Median</option><option value="min">Minimum</option><option value="max">Maximum</option><option value="count">Count</option></select></label>
          <button type="button" className="primary" onClick={runAggregate} disabled={!categoryFields.length || !measureFields.length}>Create summary dataset</button>
        </section>
        <section className="data-prepare-card">
          <h3>Pivot matrix</h3>
          <p>Turn two categorical dimensions into a cross-tab, ready for a heatmap or matrix chart.</p>
          <label className="field">Rows<select value={pivotRowId} onChange={(event) => { setPivotRowId(event.target.value); setPivotColumnId(categoryFields.find((item) => item.id !== event.target.value)?.id ?? ""); }}>{categoryFields.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
          <label className="field">Columns<select value={pivotColumnId} onChange={(event) => setPivotColumnId(event.target.value)}>{categoryFields.filter((item) => item.id !== pivotRowId).map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
          <label className="field">Values<select value={pivotMeasureId} onChange={(event) => setPivotMeasureId(event.target.value)}>{measureFields.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
          <button type="button" className="primary" onClick={runPivot} disabled={categoryFields.length < 2 || !measureFields.length || pivotRowId === pivotColumnId}>Create pivot dataset</button>
        </section>
        <section className="data-prepare-card">
          <h3>Join another dataset</h3>
          <p>Combine records by matching keys. Duplicate matches are preserved; unmatched rows can be retained.</p>
          <label className="field">Other dataset<select value={joinDataset?.id ?? ""} onChange={(event) => { const next = otherDatasets.find((item) => item.id === event.target.value); const role = dataset.fields.find((item) => item.id === joinLeftKeyId)?.role; setJoinDatasetId(event.target.value); setJoinRightKeyId(next?.fields.find((item) => item.role === role)?.id ?? ""); }}>{otherDatasets.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
          <label className="field">This dataset key<select value={joinLeftKeyId} onChange={(event) => { const role = dataset.fields.find((item) => item.id === event.target.value)?.role; setJoinLeftKeyId(event.target.value); setJoinRightKeyId(joinDataset?.fields.find((item) => item.role === role)?.id ?? ""); }}>{dataset.fields.map((item) => <option key={item.id} value={item.id}>{item.name} ({item.role})</option>)}</select></label>
          <label className="field">Other dataset key<select value={joinRightKeyId} onChange={(event) => setJoinRightKeyId(event.target.value)}>{compatibleJoinFields.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
          <label className="field">Join type<select value={joinMode} onChange={(event) => setJoinMode(event.target.value as JoinMode)}><option value="left">Left join (keep all this dataset's rows)</option><option value="inner">Inner join (matched rows only)</option></select></label>
          <button type="button" className="primary" onClick={runJoin} disabled={!joinDataset || !joinRightKeyId}>Create joined dataset</button>
          {!otherDatasets.length ? <p className="status">Import or create another dataset to enable joins.</p> : null}
        </section>
      </div>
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
