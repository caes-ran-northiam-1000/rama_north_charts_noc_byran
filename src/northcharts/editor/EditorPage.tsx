import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactElement, type ReactNode } from "react";
import { projectsApi, type ProjectDetail } from "@/api/projects";
import { ApiError } from "@/api/client";
import { getArtefact } from "@/artefacts/registry";
import { defaultDatasetForArtefact, newId } from "@/data/samples";
import type { Artefact, ArtefactMapping, ArtefactStyle, ArtefactTypeId, Dataset, ProjectDocument } from "@/data/types";
import { LIMITS } from "@/data/limits";
import { hasErrors, validateArtefact, type Issue } from "@/data/validation";
import { buildRenderInput, validationOptionsFor } from "@/artefacts/input";
import { defaultMapping, remapMapping } from "@/artefacts/mapping";
import { datasetToCsv, plottedDataCsv } from "@/export/csv";
import { composeSvgBoard, downloadBlob, downloadText, safeFilename, serialiseSvg } from "@/export/svg";
import { svgToPngBlob } from "@/export/raster";
import { useDocumentHistory } from "./useDocumentHistory";
import { useProjectSync } from "./useProjectSync";
import { AddArtefactDialog } from "./AddArtefactDialog";
import { DataStudioPanel } from "./DataStudioPanel";
import { ArtefactList } from "./ArtefactList";
import { Inspector } from "./Inspector";
import { Preview, PREVIEW_SIZE, usePreview } from "./Preview";
import { ProjectBoard } from "./ProjectBoard";
import { VersionsPanel } from "./VersionsPanel";
import { ImportPanel } from "./ImportPanel";

interface EditorPageProps {
  projectId: string;
  workspaceActions?: ReactNode;
  closeAction?: ReactNode;
  canInsertIntoNote?: boolean;
  onInsertIntoNote?: (file: File) => Promise<void>;
  onSaveReady?: (save: (() => Promise<boolean>) | null) => void;
  onTemplateApplyReady?: (apply: ((document: ProjectDocument, mode: "replace" | "add") => void) | null) => void;
  onApplyTemplate?: (document: ProjectDocument, mode: "replace" | "add") => void;
}

export function EditorPage({ projectId, workspaceActions, closeAction, canInsertIntoNote = false, onInsertIntoNote, onSaveReady, onTemplateApplyReady, onApplyTemplate }: EditorPageProps) {
  const [detail, setDetail] = useState<ProjectDetail | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setLoadError(null);
      setDetail(await projectsApi.get(projectId));
    } catch (err) {
      setLoadError(err instanceof ApiError && err.status === 404 ? "This project does not exist or was moved to trash." : err instanceof Error ? err.message : "The project could not be loaded.");
    }
  }, [projectId]);

  useEffect(() => { void load(); }, [load]);

  if (loadError) {
    return <div className="page"><div className="card load-error-card"><span className="error-mark">!</span><h1>Project unavailable</h1><p role="alert" className="field-error">{loadError}</p><a className="button primary" href="#/">Back to projects</a></div></div>;
  }
  if (!detail) return <div className="page"><p className="status" role="status">Loading project…</p></div>;

  return <Workspace
    key={detail.id}
    detail={detail}
    workspaceActions={workspaceActions}
    closeAction={closeAction}
    canInsertIntoNote={canInsertIntoNote}
    onInsertIntoNote={onInsertIntoNote}
    onSaveReady={onSaveReady}
    onTemplateApplyReady={onTemplateApplyReady}
    onApplyTemplate={onApplyTemplate}
  />;
}

interface WorkspaceProps extends Omit<EditorPageProps, "projectId"> {
  detail: ProjectDetail;
}

function Workspace({ detail, workspaceActions, closeAction, canInsertIntoNote, onInsertIntoNote, onSaveReady, onTemplateApplyReady, onApplyTemplate }: WorkspaceProps) {
  const history = useDocumentHistory(detail.document);
  const { doc, isDirty } = history;
  const sync = useProjectSync({
    projectId: detail.id,
    initialRevision: detail.revision,
    doc,
    isDirty,
    markSaved: history.markSaved,
  });

  const [selectedId, setSelectedId] = useState<string | null>(doc.artefacts[0]?.id ?? null);
  const [viewMode, setViewMode] = useState<"editor" | "board">("editor");
  const [activeDatasetId, setActiveDatasetId] = useState<string | null>(doc.datasets[0]?.id ?? null);
  const [showImport, setShowImport] = useState(false);
  const [pendingArtefact, setPendingArtefact] = useState<{
    type: ArtefactTypeId;
    dataset: Dataset;
    mapping: ArtefactMapping;
  } | null>(null);
  const selected = doc.artefacts.find((artefact) => artefact.id === selectedId) ?? doc.artefacts[0];
  const selectedArtefactIndex = selected ? doc.artefacts.findIndex((artefact) => artefact.id === selected.id) : -1;
  const dataset: Dataset | undefined =
    doc.datasets.find((item) => item.id === activeDatasetId) ??
    doc.datasets.find((item) => item.id === selected?.datasetId) ?? doc.datasets[0];
  const datasetIndex = dataset ? doc.datasets.findIndex((item) => item.id === dataset.id) : -1;
  const selectedDataset = doc.datasets.find((item) => item.id === selected?.datasetId) ?? dataset;

  const lastValid = useRef<{ key: string; element: ReactElement } | null>(null);
  const previewKey = `${selected?.id ?? "none"}:${selected?.type ?? "none"}:${selectedDataset?.id ?? "none"}`;
  const writeLastValid = useCallback((element: ReactElement) => { lastValid.current = { key: previewKey, element }; }, [previewKey]);
  const preview = usePreview(selected, selectedDataset, lastValid, previewKey, writeLastValid);
  const previewRef = useRef<HTMLDivElement>(null);
  const boardRef = useRef<HTMLDivElement>(null);
  const [exportMessage, setExportMessage] = useState<{ id: number; text: string } | null>(null);
  const exportMessageId = useRef(0);
  const notify = (text: string) => setExportMessage({ id: ++exportMessageId.current, text });
  const [reloading, setReloading] = useState(false);
  const [insertFormat, setInsertFormat] = useState<"svg" | "png" | "pdf" | "json">("png");
  const [boardExportFormat, setBoardExportFormat] = useState<"svg" | "png" | "pdf">("pdf");
  const [insertBusy, setInsertBusy] = useState(false);

  useEffect(() => {
    if (!exportMessage) return;
    const timer = window.setTimeout(() => setExportMessage(null), 3200);
    return () => window.clearTimeout(timer);
  }, [exportMessage]);

  useEffect(() => {
    onSaveReady?.(sync.save);
    return () => onSaveReady?.(null);
  }, [onSaveReady, sync.save]);

  const cellIssues = useMemo(() => {
    const map = new Map<string, string>();
    if (!selected || !dataset || !selectedDataset || dataset.id !== selectedDataset.id) return map;
    const issues: Issue[] = validateArtefact(selectedDataset, selected, validationOptionsFor(getArtefact(selected.type)));
    for (const issue of issues) {
      if (issue.recordId && issue.fieldId && !map.has(`${issue.recordId}:${issue.fieldId}`)) {
        map.set(`${issue.recordId}:${issue.fieldId}`, issue.message);
      }
    }
    return map;
  }, [selected, dataset, selectedDataset]);

  // Protect unsaved work on navigation or browser close. The API autosaves as well.
  useEffect(() => {
    const warnBeforeLeave = (event: BeforeUnloadEvent) => {
      if (!history.isDirty) return;
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warnBeforeLeave);
    return () => window.removeEventListener("beforeunload", warnBeforeLeave);
  }, [history.isDirty]);

  const dirtyRef = useRef(isDirty);
  dirtyRef.current = isDirty;
  const saveRef = useRef(sync.save);
  saveRef.current = sync.save;
  const saveIfNeeded = useCallback(async () => (dirtyRef.current ? saveRef.current() : true), []);

  const openAddArtefact = (type: ArtefactTypeId) => {
    if (doc.datasets.length >= LIMITS.maxDatasetsPerProject) {
      notify(`A project can hold at most ${LIMITS.maxDatasetsPerProject} datasets.`);
      return;
    }
    if (doc.artefacts.length >= LIMITS.maxArtefactsPerProject) {
      notify(`A project can hold at most ${LIMITS.maxArtefactsPerProject} artefacts.`);
      return;
    }
    const definition = getArtefact(type);
    const slots = definition.slots ?? [];
    const chartDataset = defaultDatasetForArtefact(type, definition.label, slots);
    const mapping = defaultMapping(chartDataset, slots);
    if (!mapping || slots.some((slot) => slot.required && !mapping[slot.key])) {
      notify(`The default dataset for ${definition.label} is missing a required field.`);
      return;
    }
    setPendingArtefact({ type, dataset: chartDataset, mapping });
  };

  const createPendingArtefact = () => {
    if (!pendingArtefact) return;
    const { type, dataset: chartDataset, mapping } = pendingArtefact;
    const definition = getArtefact(type);
    const artefact: Artefact = {
      id: newId("art"),
      type,
      datasetId: chartDataset.id,
      mapping,
      style: {
        title: definition.label,
        palette: "indigo",
        legend: definition.family === "part-to-whole",
        showValues: true,
      },
    };
    history.edit((document) => ({
      ...document,
      datasets: [...document.datasets, chartDataset],
      artefacts: [...document.artefacts, artefact],
    }));
    setSelectedId(artefact.id);
    setActiveDatasetId(chartDataset.id);
    setPendingArtefact(null);
    setExportMessage(null);
  };

  const selectArtefact = (id: string) => {
    setSelectedId(id);
    const chosen = doc.artefacts.find((artefact) => artefact.id === id);
    if (chosen) setActiveDatasetId(chosen.datasetId);
  };

  const importDataset = (imported: Dataset) => {
    if (doc.datasets.length >= LIMITS.maxDatasetsPerProject) {
      notify(`A project can hold at most ${LIMITS.maxDatasetsPerProject} datasets.`);
      return;
    }
    history.edit((document) => ({ ...document, datasets: [...document.datasets, imported] }));
    setActiveDatasetId(imported.id);
    setShowImport(false);
    notify(`Dataset “${imported.name}” created with ${imported.records.length} rows.`);
  };

  const removeArtefact = (id: string) => {
    const remaining = doc.artefacts.filter((artefact) => artefact.id !== id);
    history.edit((document) => ({ ...document, artefacts: remaining }));
    if (selectedId === id) {
      const next = remaining[0];
      setSelectedId(next?.id ?? null);
      if (next) setActiveDatasetId(next.datasetId);
    }
  };

  const updateSelected = (patch: (artefact: Artefact) => Artefact, groupKey?: string) => {
    if (!selected) return;
    history.edit(
      (document) => ({ ...document, artefacts: document.artefacts.map((artefact) => artefact.id === selected.id ? patch(artefact) : artefact) }),
      groupKey,
    );
  };

  const changeType = (type: ArtefactTypeId) =>
    updateSelected((artefact) => {
      // Switching to a chart that needs more fields (for example scatter) fills them in
      // from the dataset; fields chosen earlier are kept.
      const source = doc.datasets.find((item) => item.id === artefact.datasetId);
      const mapping = source ? defaultMapping(source, getArtefact(type).slots, artefact.mapping) : null;
      return { ...artefact, type, mapping: mapping ?? artefact.mapping };
    });
  const changeStyle = (partial: Partial<ArtefactStyle>, groupKey: string) =>
    updateSelected((artefact) => ({ ...artefact, style: { ...artefact.style, ...partial } }), groupKey);
  const changeMapping = (partial: Partial<Artefact["mapping"]>) =>
    updateSelected((artefact) => ({ ...artefact, mapping: { ...artefact.mapping, ...partial } }));
  const updateDocName = (name: string) => history.edit((document) => ({ ...document, name }), "doc:name");

  const getPreviewSvg = () => previewRef.current?.querySelector("svg") as SVGSVGElement | null;
  const exportJson = () => {
    downloadText(safeFilename(doc.name, "json"), JSON.stringify(doc, null, 2), "application/json");
    notify("Portable project JSON exported.");
  };
  const buildExport = async (format: "svg" | "png" | "pdf" | "json"): Promise<Blob> => {
    if (format === "json") return new Blob([JSON.stringify(doc, null, 2)], { type: "application/json" });
    const svg = getPreviewSvg();
    if (!svg) throw new Error("There is no valid chart preview to export.");
    if (format === "svg") return new Blob([serialiseSvg(svg)], { type: "image/svg+xml" });
    if (format === "png") return svgToPngBlob(serialiseSvg(svg), PREVIEW_SIZE.width, PREVIEW_SIZE.height, 2);
    const { svgToPdfBlob } = await import("@/export/pdf");
    return svgToPdfBlob(svg, PREVIEW_SIZE.width, PREVIEW_SIZE.height);
  };
  const insertSelected = async () => {
    if (!onInsertIntoNote) return;
    setInsertBusy(true);
    try {
      const blob = await buildExport(insertFormat);
      await onInsertIntoNote(new File([blob], safeFilename(doc.name, insertFormat), { type: blob.type }));
      notify(`${insertFormat.toUpperCase()} inserted into the selected note.`);
    } catch (err) {
      notify(err instanceof Error ? err.message : "The chart could not be inserted into the note.");
    } finally {
      setInsertBusy(false);
    }
  };
  const applyTemplate = (template: ProjectDocument, mode: "replace" | "add") => {
    if (mode === "replace") {
      if (!window.confirm("Replace this project's current data and artefacts with the selected template?")) return;
      const next = structuredClone(template);
      next.name = doc.name;
      history.edit(() => next, "template:replace");
      setSelectedId(next.artefacts[0]?.id ?? null);
      setActiveDatasetId(next.datasets[0]?.id ?? null);
    } else {
      const sourceDataset = template.datasets[0];
      const sourceArtefact = template.artefacts[0];
      if (!sourceDataset || !sourceArtefact) {
        notify("This template has no chart and dataset to add.");
        return;
      }
      if (doc.datasets.length >= LIMITS.maxDatasetsPerProject || doc.artefacts.length >= LIMITS.maxArtefactsPerProject) {
        notify(`This project has reached its limit of ${LIMITS.maxDatasetsPerProject} datasets or ${LIMITS.maxArtefactsPerProject} artefacts.`);
        return;
      }
      const datasetId = newId("ds");
      const fieldIds = new Map(sourceDataset.fields.map((field) => [field.id, newId("f")]));
      const dataset: Dataset = {
        ...structuredClone(sourceDataset),
        id: datasetId,
        fields: sourceDataset.fields.map((field) => ({ ...field, id: fieldIds.get(field.id)! })),
        records: sourceDataset.records.map((record) => ({
          id: newId("r"),
          values: Object.fromEntries(Object.entries(record.values).map(([fieldId, value]) => [fieldIds.get(fieldId) ?? fieldId, value])),
        })),
      };
      const artefact: Artefact = {
        ...structuredClone(sourceArtefact),
        id: newId("art"),
        datasetId,
        mapping: remapMapping(sourceArtefact.mapping, fieldIds),
      };
      history.edit((current) => ({
        ...current,
        datasets: [...current.datasets, dataset],
        artefacts: [...current.artefacts, artefact],
      }));
      setSelectedId(artefact.id);
      setActiveDatasetId(dataset.id);
      notify(`Added “${artefact.style.title}” to this project.`);
    }
    onApplyTemplate?.(template, mode);
  };
  useEffect(() => {
    onTemplateApplyReady?.(applyTemplate);
    return () => onTemplateApplyReady?.(null);
  }, [onTemplateApplyReady, applyTemplate]);
  const exportCsv = () => {
    if (!dataset) return notify("Choose a dataset before exporting CSV.");
    downloadText(safeFilename(dataset.name, "csv"), `\uFEFF${datasetToCsv(dataset)}`, "text/csv");
    notify("Dataset CSV exported.");
  };
  /** The numbers behind the selected figure, plus any statistics it derived, so a figure can be audited. */
  const exportBoard = async () => {
    try {
      const charts = Array.from(boardRef.current?.querySelectorAll("svg") ?? []);
      const board = composeSvgBoard(charts, doc.name);
      const serialized = serialiseSvg(board);
      const width = Number(board.getAttribute("width"));
      const height = Number(board.getAttribute("height"));
      let blob: Blob;
      if (boardExportFormat === "svg") {
        blob = new Blob([serialized], { type: "image/svg+xml;charset=utf-8" });
      } else if (boardExportFormat === "png") {
        blob = await svgToPngBlob(serialized, width, height, 2);
      } else {
        const { svgToPdfBlob } = await import("@/export/pdf");
        blob = await svgToPdfBlob(board, width, height);
      }
      downloadBlob(safeFilename(doc.name + " board", boardExportFormat), blob);
      notify("Project board exported as " + boardExportFormat.toUpperCase() + ".");
    } catch (error) {
      notify(error instanceof Error ? error.message : "The project board could not be exported.");
    }
  };

  const exportPlottedCsv = () => {
    if (!selected || !selectedDataset) return notify("Select a chart before exporting its data.");
    const definition = getArtefact(selected.type);
    if (hasErrors(validateArtefact(selectedDataset, selected, validationOptionsFor(definition)))) {
      return notify("Fix the data issues before exporting this chart's numbers.");
    }
    const { data, summary } = plottedDataCsv(selected.type, buildRenderInput(selectedDataset, selected, definition));
    const stem = selected.style.title || definition.label;
    downloadText(safeFilename(`${stem} data`, "csv"), `\uFEFF${data}`, "text/csv");
    if (summary) {
      window.setTimeout(() => downloadText(safeFilename(`${stem} statistics`, "csv"), `\uFEFF${summary}`, "text/csv"), 250);
    }
    notify(summary ? "Chart data and statistics CSV exported." : "Chart data CSV exported.");
  };

  const reloadLatest = async () => {
    setReloading(true);
    try {
      const latest = await projectsApi.get(detail.id);
      history.reset(latest.document);
      sync.resumeAfterReload(latest.revision, latest.document);
      setSelectedId(latest.document.artefacts[0]?.id ?? null);
      setActiveDatasetId(latest.document.datasets[0]?.id ?? null);
      notify("Latest saved version loaded.");
    } catch (err) {
      notify(err instanceof Error ? err.message : "The latest project could not be loaded.");
    } finally { setReloading(false); }
  };

  const restoredFromVersion = useCallback(async () => {
    const latest = await projectsApi.get(detail.id);
    history.reset(latest.document);
    sync.resumeAfterReload(latest.revision, latest.document);
    setSelectedId(latest.document.artefacts[0]?.id ?? null);
    setActiveDatasetId(latest.document.datasets[0]?.id ?? null);
  }, [detail.id, history, sync]);

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const mod = event.ctrlKey || event.metaKey;
    const target = event.target as HTMLElement;
    const inText = target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT" || target.isContentEditable;
    const key = event.key.toLowerCase();
    if (mod && key === "s") {
      event.preventDefault();
      void sync.save();
    } else if (mod && key === "z" && !inText) {
      event.preventDefault();
      if (event.shiftKey) history.redo(); else history.undo();
    } else if (mod && key === "y" && !inText) {
      event.preventDefault();
      history.redo();
    }
  };

  return (
    <div className="editor-shell" onKeyDown={onKeyDown}>
      <header className="app-header editor-header">
        <div className="header-project-field">
          <label htmlFor="project-name">PROJECT</label>
          <input id="project-name" value={doc.name} maxLength={LIMITS.maxNameLength} onChange={(event) => updateDocName(event.target.value)} />
        </div>
        <div className="northcharts-header-controls">
          <div className="history-tools">
            <button type="button" onClick={history.undo} disabled={!history.canUndo} aria-keyshortcuts="Control+Z Meta+Z" title="Undo (Ctrl/Cmd+Z)" aria-label="Undo">Undo</button>
            <button type="button" onClick={history.redo} disabled={!history.canRedo} aria-keyshortcuts="Control+Shift+Z Control+Y" title="Redo (Ctrl/Cmd+Shift+Z)" aria-label="Redo">Redo</button>
          </div>
          {workspaceActions}
          <button type="button" className="northcharts-toolbar-button northcharts-view-toggle" onClick={() => setViewMode((mode) => mode === "editor" ? "board" : "editor")} aria-pressed={viewMode === "board"}>{viewMode === "board" ? "Editor view" : "Board view"}</button>
          <div className="header-tools">
            <button type="button" className="primary save-button" onClick={() => void sync.save()} disabled={sync.status === "saving" || sync.status === "conflict"} aria-keyshortcuts="Control+S Meta+S">{sync.status === "saving" ? "Saving…" : "Save"}</button>
          </div>
          <div className="export-tools" aria-label="Note insertion">
            <label className="northcharts-format-select">
              <span className="visually-hidden">Export format</span>
              <select aria-label="Export format" value={insertFormat} onChange={(event) => setInsertFormat(event.target.value as typeof insertFormat)}>
                <option value="svg">SVG</option><option value="png">PNG</option><option value="pdf">PDF</option><option value="json">JSON</option>
              </select>
            </label>
            <button type="button" className="primary" onClick={() => void insertSelected()} disabled={!canInsertIntoNote || insertBusy || (insertFormat !== "json" && !selected)} title={canInsertIntoNote ? "Insert the selected export format into the current note" : "Select a note in North1000 first"}>{insertBusy ? "Inserting…" : "Insert into Note"}</button>
          </div>
          {closeAction ? <div className="northcharts-close-actions">{closeAction}</div> : null}
        </div>
      </header>

      {sync.status === "conflict" ? (
        <div className="banner conflict-banner" role="alert">
          <div><strong>Another version was saved elsewhere.</strong><span>{sync.message} Export your current work as JSON before reloading if you need to preserve it.</span></div>
          <div className="row"><button type="button" onClick={exportJson}>Export my changes</button><button type="button" className="primary" onClick={() => void reloadLatest()} disabled={reloading}>{reloading ? "Reloading…" : "Reload latest"}</button></div>
        </div>
      ) : null}

      {showImport ? <ImportPanel onImport={importDataset} onClose={() => setShowImport(false)} /> : null}
      {exportMessage ? <div key={exportMessage.id} className="editor-message" role="status" aria-live="polite">{exportMessage.text}</div> : null}

      <div className="editor-workspace">
        <aside className="panel artefact-panel" aria-label="Artefacts and versions">
          <ArtefactList artefacts={doc.artefacts} selectedId={selected?.id ?? null} onSelect={selectArtefact} onAdd={openAddArtefact} onRemove={removeArtefact} />
          <div className="panel-separator" />
          <details className="versions-details">
            <summary><span>Project versions</span><small>Restore earlier work</small></summary>
            <VersionsPanel projectId={detail.id} onSaveRequested={saveIfNeeded} getRevision={sync.getRevision} onRestored={restoredFromVersion} />
          </details>
        </aside>

        <div className="editor-center-column">
          {viewMode === "board" ? (
            <section className="panel project-board-panel" aria-label="Project chart board">
              <div className="panel-topline">
                <div><span className="eyebrow">PROJECT OVERVIEW</span><h2>Chart board</h2></div>
                <div className="row">
                  <span className="status">{doc.artefacts.length} visual{doc.artefacts.length === 1 ? "" : "s"}</span>
                  <label className="northcharts-board-format"><span className="visually-hidden">Board export format</span><select aria-label="Board export format" value={boardExportFormat} onChange={(event) => setBoardExportFormat(event.target.value as typeof boardExportFormat)}><option value="pdf">PDF</option><option value="png">PNG</option><option value="svg">SVG</option></select></label>
                  <button type="button" className="primary" onClick={() => void exportBoard()}>Export board</button>
                </div>
              </div>
              <div ref={boardRef}><ProjectBoard artefacts={doc.artefacts} datasets={doc.datasets} onOpen={(id) => { const target = doc.artefacts.find((item) => item.id === id); setSelectedId(id); if (target) setActiveDatasetId(target.datasetId); setViewMode("editor"); }} /></div>
            </section>
          ) : <>
          <section className="panel preview-panel" aria-label="Live chart preview">
            <div className="panel-topline">
              <div><span className="eyebrow">CANVAS</span><h2>Live preview</h2></div>
              <div className="preview-meta"><span className="live-indicator" /> Live rendering <span className="meta-separator">·</span>{selected ? getArtefact(selected.type).label : "No artefact selected"}</div>
            </div>
            <Preview artefact={selected} dataset={selectedDataset} result={preview} containerRef={previewRef} />
          </section>

          <section className="panel data-panel" aria-label="Dataset editor">
            <div className="panel-topline data-panel-heading">
              <div><span className="eyebrow">{selectedArtefactIndex >= 0 ? `DATA STUDIO ${selectedArtefactIndex + 1}` : "DATA STUDIO"}</span><h2>{datasetIndex >= 0 ? `Dataset ${datasetIndex + 1}` : "Dataset"}</h2></div>
              <div className="row data-actions"><button type="button" onClick={() => setShowImport((open) => !open)} aria-expanded={showImport}>＋ Import data</button><button type="button" onClick={exportCsv} disabled={!dataset}>↓ CSV</button><button type="button" onClick={exportPlottedCsv} disabled={!selected} title="Download the numbers behind the selected chart, plus its statistics where it has any">↓ Chart data</button></div>
            </div>
            {doc.datasets.length > 1 ? (
              <label className="field dataset-select">Active dataset
                <select value={dataset?.id ?? ""} onChange={(event) => setActiveDatasetId(event.target.value)}>
                  {doc.datasets.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
                </select>
              </label>
            ) : null}
            {dataset ? <DataStudioPanel dataset={dataset} datasets={doc.datasets} cellIssues={cellIssues} datasetIndex={datasetIndex} onChange={history.edit} onAddChart={openAddArtefact} onCreateDataset={importDataset} onNotify={notify} /> : <div className="empty-data"><strong>No dataset yet</strong><p>Import CSV, TSV, JSON or paste spreadsheet data to begin.</p><button type="button" className="primary" onClick={() => setShowImport(true)}>Import a dataset</button></div>}
          </section>
          </>}
        </div>

        <aside className="panel inspector-panel" aria-label="Artefact properties">
          <div className="panel-topline"><div><span className="eyebrow">DESIGN CONTROLS</span><h2>Properties</h2></div><span className="properties-icon">◈</span></div>
          <Inspector artefact={selected} onChangeType={changeType} onChangeStyle={changeStyle} onChangeMapping={changeMapping} categoryOptions={doc.datasets.find((item) => item.id === selected?.datasetId)?.fields.filter((field) => field.role === "category") ?? []} measureOptions={doc.datasets.find((item) => item.id === selected?.datasetId)?.fields.filter((field) => field.role === "measure") ?? []} />
          <div className="inspector-footnote"><span>✦</span><p>Changes update your preview instantly. Your project saves automatically, and you can undo any edit.</p></div>
        </aside>
      </div>
      {pendingArtefact ? (
        <AddArtefactDialog
          type={pendingArtefact.type}
          dataset={pendingArtefact.dataset}
          mapping={pendingArtefact.mapping}
          onCancel={() => setPendingArtefact(null)}
          onCreate={createPendingArtefact}
        />
      ) : null}
    </div>
  );
}
