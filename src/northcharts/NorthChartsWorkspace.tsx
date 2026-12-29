import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Archive, Check, ChevronDown, Copy, FolderOpen, Plus, RotateCcw, Search,
  Star, X,
} from "lucide-react";
import { projectsApi, type ProjectSummary } from "@/api/projects";
import { EditorPage } from "@/editor/EditorPage";
import { sampleDocument, templateDocument, type TemplateId } from "@/data/samples";
import { ProjectDocumentSchema } from "@/data/schema";
import { downloadText, safeFilename } from "@/export/svg";
import { PROJECT_FORMAT, PROJECT_FORMAT_VERSION, type ProjectDocument } from "@/data/types";
import "./northcharts.css";
import "./northcharts-native.css";

type InsertHandler = (file: File) => Promise<void>;
type TemplateView = "featured" | "all" | "recent" | "favorites" | "mine";

const templates: Array<{ id: TemplateId; name: string; category: string; description: string; tags: string[] }> = [
  { id: "revenue", name: "Revenue breakdown", category: "Business & Finance", description: "A clear part-to-whole view for product or category shares.", tags: ["revenue", "finance", "share"] },
  { id: "monthly", name: "Monthly performance", category: "Analytical Charts", description: "Track movement and patterns across a year of results.", tags: ["trend", "time", "performance"] },
  { id: "regional", name: "Regional comparison", category: "Comparison", description: "Compare performance across regions or business units.", tags: ["regions", "sales", "comparison"] },
  { id: "executive", name: "Executive snapshot", category: "Dashboards", description: "Put important business measures into a compact scorecard.", tags: ["kpi", "business", "metrics"] },
  { id: "funnel", name: "Conversion journey", category: "Process & Workflow", description: "Understand the drop-off from first contact to customer.", tags: ["funnel", "process", "conversion"] },
  { id: "profit", name: "Profit movement", category: "Business & Finance", description: "Explain how individual drivers build to a final result.", tags: ["profit", "finance", "waterfall"] },
  { id: "dose", name: "Dose response", category: "Statistics", description: "Relate two measurements with a scatter plot and fitted line with R².", tags: ["scatter", "regression", "science"] },
  { id: "groups", name: "Group comparison", category: "Statistics", description: "Compare repeated measurements across groups with box plots and raw points.", tags: ["box plot", "replicates", "distribution"] },
  { id: "effects", name: "Effect sizes", category: "Education & Research", description: "Show estimates and intervals across studies with a reference line.", tags: ["forest plot", "meta-analysis", "uncertainty"] },
  { id: "targets", name: "Progress against targets", category: "Planning & Project Management", description: "Compare actual with target for each milestone.", tags: ["bullet", "targets", "progress"] },
  { id: "matrix", name: "Condition matrix", category: "Analytical Charts", description: "See intensity across samples and conditions in a heatmap.", tags: ["heatmap", "matrix", "conditions"] },
];

const templateCategories = [
  "All Templates", "Analytical Charts", "Business & Finance", "Statistics", "Comparison",
  "Planning & Project Management", "Timelines", "Process & Workflow", "Hierarchies",
  "Networks", "Education & Research", "Infographics", "Dashboards", "General Diagrams",
];
const templateViewLabels: Record<TemplateView, string> = {
  featured: "Featured", all: "All Templates", recent: "Recently Used", favorites: "Favorites", mine: "My Templates",
};
const emptyDocument = (name = "Untitled project"): ProjectDocument => ({
  format: PROJECT_FORMAT,
  formatVersion: PROJECT_FORMAT_VERSION,
  name,
  datasets: [],
  artefacts: [],
});

function readTemplateIds(key: string): string[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(key) || "[]");
    return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === "string") : [];
  } catch {
    return [];
  }
}

function templateDocumentFor(id: TemplateId) {
  const item = templates.find((template) => template.id === id)!;
  return templateDocument(item.name, id);
}

function TemplateThumb({ id }: { id: TemplateId }) {
  const document = useMemo(() => templateDocumentFor(id), [id]);
  const values = document.datasets[0]?.records.map((record) => {
    const field = document.datasets[0].fields.find((candidate) => candidate.role === "measure");
    return field ? Number(record.values[field.id]) || 0 : 0;
  }).slice(0, 7) ?? [];
  const max = Math.max(...values, 1);
  return <svg viewBox="0 0 180 72" role="img" aria-label={`${templates.find((template) => template.id === id)?.name} chart preview`}>
    <path d="M12 61.5H169" stroke="#dbe6f2" />
    {values.map((value, index) => {
      const height = Math.max(6, (value / max) * 44);
      return <rect key={index} x={20 + index * 21} y={60 - height} width="12" height={height} rx="4" fill={index === 0 ? "#3278ca" : "#7ba9df"} />;
    })}
  </svg>;
}

export interface NorthChartsWorkspaceProps {
  canInsertIntoNote?: boolean;
  onInsertIntoNote?: InsertHandler;
  onClose?: () => void;
}

export default function NorthChartsWorkspace({
  canInsertIntoNote = false,
  onInsertIntoNote,
  onClose,
}: NorthChartsWorkspaceProps) {
  const [activeProjectId, setActiveProjectId] = useState("");
  const [projects, setProjects] = useState<ProjectSummary[]>([]);
  const [trashedProjects, setTrashedProjects] = useState<ProjectSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [projectMenuOpen, setProjectMenuOpen] = useState(false);
  const [showTrash, setShowTrash] = useState(false);
  const [templatesOpen, setTemplatesOpen] = useState(false);
  const [templateQuery, setTemplateQuery] = useState("");
  const [templateCategory, setTemplateCategory] = useState("All Templates");
  const [templateView, setTemplateView] = useState<TemplateView>("featured");
  const [selectedTemplateId, setSelectedTemplateId] = useState<TemplateId>("revenue");
  const [favoriteTemplates, setFavoriteTemplates] = useState<string[]>(() => readTemplateIds("north1000:northcharts:favorites"));
  const [recentTemplates, setRecentTemplates] = useState<string[]>(() => readTemplateIds("north1000:northcharts:recent"));
  const saveCurrentRef = useRef<(() => Promise<boolean>) | null>(null);
  const applyTemplateRef = useRef<((document: ProjectDocument, mode: "replace" | "add") => void) | null>(null);
  const initializedRef = useRef(false);
  const projectMenuRef = useRef<HTMLDivElement>(null);
  const projectImportRef = useRef<HTMLInputElement>(null);
  const registerSaveHandler = useCallback((save: (() => Promise<boolean>) | null) => {
    saveCurrentRef.current = save;
  }, []);
  const registerTemplateHandler = useCallback((apply: ((document: ProjectDocument, mode: "replace" | "add") => void) | null) => {
    applyTemplateRef.current = apply;
  }, []);

  const refreshProjects = useCallback(async () => {
    const [active, trashed] = await Promise.all([projectsApi.list(), projectsApi.list(undefined, true)]);
    setProjects(active);
    setTrashedProjects(trashed);
    return active;
  }, []);

  useEffect(() => {
    if (initializedRef.current) return;
    initializedRef.current = true;
    void (async () => {
      setLoading(true);
      try {
        let rows = await refreshProjects();
        if (rows.length === 0) {
          const starter = await projectsApi.create("Untitled project", sampleDocument("Untitled project"));
          rows = await refreshProjects();
          setActiveProjectId(starter.id);
        } else {
          setActiveProjectId(rows[0].id);
        }
      } catch (reason) {
        setError(reason instanceof Error ? reason.message : "North Charts projects could not be loaded.");
      } finally {
        setLoading(false);
      }
    })();
  }, [refreshProjects]);

  useEffect(() => {
    if (!templatesOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setTemplatesOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [templatesOpen]);

  useEffect(() => {
    const closeMenu = (event: MouseEvent) => {
      if (event.target instanceof Node && !projectMenuRef.current?.contains(event.target)) setProjectMenuOpen(false);
    };
    document.addEventListener("mousedown", closeMenu);
    return () => document.removeEventListener("mousedown", closeMenu);
  }, []);

  const currentProject = projects.find((project) => project.id === activeProjectId) ?? null;
  const selectedTemplate = templates.find((template) => template.id === selectedTemplateId) ?? templates[0];
  const templateResults = useMemo(() => {
    let rows = templates;
    if (templateView === "featured") rows = rows.filter((item) => ["revenue", "monthly", "regional"].includes(item.id));
    if (templateView === "favorites") rows = rows.filter((item) => favoriteTemplates.includes(item.id));
    if (templateView === "recent") rows = recentTemplates.map((id) => templates.find((item) => item.id === id)).filter((item): item is typeof templates[number] => Boolean(item));
    const query = templateQuery.trim().toLocaleLowerCase();
    return rows.filter((item) =>
      (templateCategory === "All Templates" || item.category === templateCategory) &&
      (!query || `${item.name} ${item.description} ${item.category} ${item.tags.join(" ")}`.toLocaleLowerCase().includes(query)),
    );
  }, [favoriteTemplates, recentTemplates, templateCategory, templateQuery, templateView]);

  const saveBeforeSwitch = useCallback(async () => {
    try {
      if (saveCurrentRef.current && !(await saveCurrentRef.current())) {
        setError("The current project could not be saved. It remains open and your edits are preserved.");
        return false;
      }
      setError("");
      return true;
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "The current project could not be saved.");
      return false;
    }
  }, []);

  const switchProject = useCallback(async (id: string) => {
    if (id === activeProjectId || !(await saveBeforeSwitch())) return;
    setActiveProjectId(id);
    setProjectMenuOpen(false);
    setNotice("");
  }, [activeProjectId, saveBeforeSwitch]);

  const createProject = useCallback(async (document: ProjectDocument) => {
    if (!(await saveBeforeSwitch())) return;
    try {
      const created = await projectsApi.create(document.name, document);
      await refreshProjects();
      setActiveProjectId(created.id);
      setProjectMenuOpen(false);
      setTemplatesOpen(false);
      setError("");
      setNotice(`Created “${created.name}”.`);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "The project could not be created.");
    }
  }, [refreshProjects, saveBeforeSwitch]);

  const duplicateProject = async () => {
    if (!currentProject || !(await saveBeforeSwitch())) return;
    try {
      const detail = await projectsApi.get(currentProject.id);
      const document = structuredClone(detail.document);
      document.name = `${document.name.slice(0, 115)} copy`;
      const created = await projectsApi.create(document.name, document);
      await refreshProjects();
      setActiveProjectId(created.id);
      setProjectMenuOpen(false);
      setNotice(`Created “${created.name}”.`);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "The project could not be duplicated.");
    }
  };

  const trashCurrentProject = async () => {
    if (!currentProject || !(await saveBeforeSwitch())) return;
    if (!window.confirm(`Move “${currentProject.name}” to the project trash? You can restore it later.`)) return;
    try {
      await projectsApi.trash(currentProject.id);
      const rows = await refreshProjects();
      setActiveProjectId(rows[0]?.id ?? "");
      setProjectMenuOpen(false);
      setNotice(`Moved “${currentProject.name}” to trash.`);
      if (!rows.length) {
        const starter = await projectsApi.create("Untitled project", sampleDocument("Untitled project"));
        await refreshProjects();
        setActiveProjectId(starter.id);
      }
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "The project could not be moved to trash.");
    }
  };

  const restoreProject = async (project: ProjectSummary) => {
    try {
      const restored = await projectsApi.restore(project.id);
      await refreshProjects();
      setActiveProjectId(restored.id);
      setProjectMenuOpen(false);
      setShowTrash(false);
      setNotice(`Restored “${restored.name}”.`);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "The project could not be restored.");
    }
  };

  const exportWorkspaceBackup = async () => {
    try {
      if (saveCurrentRef.current && !(await saveCurrentRef.current())) {
        throw new Error("Save the current project before creating a workspace backup.");
      }
      const backup = await projectsApi.exportBackup();
      const stamp = new Date().toISOString().slice(0, 10);
      downloadText(safeFilename("northcharts-workspace-" + stamp, "json"), JSON.stringify(backup, null, 2), "application/json");
      setProjectMenuOpen(false);
      setError("");
      setNotice("Workspace backup exported with " + backup.projects.length + " projects and " + backup.versions.length + " saved versions.");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "The workspace backup could not be created.");
    }
  };

  const importProjectFile = async (file?: File) => {
    if (!file) return;
    try {
      if (file.size > 50 * 1024 * 1024) throw new Error("This JSON file is larger than the 50 MB import limit.");
      const parsed: unknown = JSON.parse(await file.text());
      if (parsed && typeof parsed === "object" && (parsed as { format?: string }).format === "northcharts.backup") {
        if (!(await saveBeforeSwitch())) return;
        const result = await projectsApi.importBackup(parsed);
        const rows = await refreshProjects();
        if (result.projectsImported > 0 && rows.length) setActiveProjectId(rows[0].id);
        setProjectMenuOpen(false);
        setError("");
        setNotice("Workspace restored: " + result.projectsImported + " projects and " + result.versionsImported + " versions imported; " + result.skipped + " existing projects skipped.");
      } else {
        const result = ProjectDocumentSchema.safeParse(parsed);
        if (!result.success) {
          throw new Error("This is not a supported NorthCharts project or workspace backup: " + (result.error.issues[0]?.message ?? "invalid project data"));
        }
        await createProject(result.data as ProjectDocument);
        setNotice("Imported “" + result.data.name + "”.");
      }
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "The NorthCharts project could not be imported.");
    } finally {
      if (projectImportRef.current) projectImportRef.current.value = "";
    }
  };

  const rememberTemplate = (id: TemplateId) => {
    const next = [id, ...recentTemplates.filter((item) => item !== id)].slice(0, 8);
    setRecentTemplates(next);
    localStorage.setItem("north1000:northcharts:recent", JSON.stringify(next));
  };

  const onTemplateApplied = (document: ProjectDocument, mode: "replace" | "add") => {
    const id = selectedTemplateId;
    rememberTemplate(id);
    setTemplatesOpen(false);
    setNotice(mode === "add" ? `Added “${document.name}” to the current project.` : `Applied “${document.name}” to the current project.`);
    void refreshProjects();
  };
  const applyTemplateToCurrent = (document: ProjectDocument, mode: "replace" | "add") => {
    if (!applyTemplateRef.current) {
      setError("The North Charts editor is still loading. Try applying this template again.");
      return;
    }
    applyTemplateRef.current(document, mode);
  };

  const switchTemplate = async (id: TemplateId) => {
    setSelectedTemplateId(id);
    await createProject(templateDocumentFor(id));
    rememberTemplate(id);
  };

  const toggleFavorite = (id: string) => {
    const next = favoriteTemplates.includes(id)
      ? favoriteTemplates.filter((item) => item !== id)
      : [...favoriteTemplates, id];
    setFavoriteTemplates(next);
    localStorage.setItem("north1000:northcharts:favorites", JSON.stringify(next));
  };

  const closeButton = onClose ? <button type="button" className="northcharts-toolbar-button northcharts-close-button" aria-label="Close North Charts" title="Close North Charts" onClick={onClose}>Close.</button> : null;
  const workspaceActions = (
    <div className="northcharts-toolbar-actions">
      <div className="northcharts-project-menu" ref={projectMenuRef}>
        <button type="button" className="northcharts-toolbar-button" aria-expanded={projectMenuOpen} onClick={() => setProjectMenuOpen((open) => !open)}>
          <FolderOpen size={15} /> Projects <ChevronDown size={13} />
        </button>
        {projectMenuOpen && <div className="northcharts-project-popover" role="menu" aria-label="North Charts projects">
          <div className="northcharts-popover-heading">Projects</div>
          <div className="northcharts-project-list">
            {projects.map((project) => <button key={project.id} type="button" role="menuitem" className={project.id === activeProjectId ? "selected" : ""} onClick={() => void switchProject(project.id)}>
              <span>{project.id === activeProjectId ? <Check size={14} /> : <span className="northcharts-project-dot" />}</span>
              <span className="northcharts-project-copy"><strong>{project.name}</strong><small>{project.artefactCount} artefacts · {new Date(project.updatedAt).toLocaleDateString()}</small></span>
            </button>)}
          </div>
          <div className="northcharts-popover-actions">
            <button type="button" role="menuitem" onClick={() => void createProject(emptyDocument())}><Plus size={14} /> New blank project</button>
            <button type="button" role="menuitem" onClick={() => { setProjectMenuOpen(false); setTemplatesOpen(true); setTemplateView("all") }}><Star size={14} /> New from template</button>
            <button type="button" role="menuitem" onClick={() => { setProjectMenuOpen(false); projectImportRef.current?.click() }}><FolderOpen size={14} /> Import project / backup JSON</button>
            <button type="button" role="menuitem" onClick={() => void exportWorkspaceBackup()}><Archive size={14} /> Export all projects and versions</button>
            <button type="button" role="menuitem" onClick={() => void duplicateProject()} disabled={!currentProject}><Copy size={14} /> Duplicate project</button>
            <button type="button" role="menuitem" onClick={() => { setProjectMenuOpen(false); const field = document.getElementById("project-name"); field?.focus(); if (field instanceof HTMLInputElement) field.select(); }} disabled={!currentProject}><span className="northcharts-text-icon">Aa</span> Rename project</button>
            <button type="button" role="menuitem" onClick={() => void trashCurrentProject()} disabled={!currentProject}><Archive size={14} /> Move to trash</button>
          </div>
          <button type="button" className="northcharts-trash-toggle" onClick={() => setShowTrash((show) => !show)} aria-expanded={showTrash}>
            <Archive size={13} /> {showTrash ? "Hide trash" : `Trash${trashedProjects.length ? ` · ${trashedProjects.length}` : ""}`}
          </button>
          {showTrash && <div className="northcharts-project-list northcharts-trashed-list">
            {trashedProjects.length ? trashedProjects.map((project) => <button key={project.id} type="button" role="menuitem" onClick={() => void restoreProject(project)}><span><RotateCcw size={13} /></span><span className="northcharts-project-copy"><strong>{project.name}</strong><small>Restore project</small></span></button>) : <p>No projects in trash.</p>}
          </div>}
        </div>}
      </div>
      <button type="button" className="northcharts-toolbar-button" onClick={() => setTemplatesOpen(true)}><Star size={14} /> Templates</button>
    </div>
  );

  if (loading) return <div className="northcharts-native-workspace">{closeButton}<p className="northcharts-workspace-loading" role="status">Opening your North Charts workspace…</p></div>;
  if (error && !activeProjectId) return <div className="northcharts-native-workspace">{closeButton}<p className="northcharts-workspace-error" role="alert">{error}</p></div>;

  return <div className="northcharts-native-workspace">
    <input ref={projectImportRef} type="file" accept=".json,application/json" hidden onChange={(event) => void importProjectFile(event.target.files?.[0])} />
    {error && <div className="northcharts-workspace-message error" role="alert">{error}<button type="button" aria-label="Dismiss error" onClick={() => setError("")}><X size={14} /></button></div>}
    {notice && <div className="northcharts-workspace-message" role="status">{notice}<button type="button" aria-label="Dismiss message" onClick={() => setNotice("")}><X size={14} /></button></div>}
    {activeProjectId && <EditorPage
      projectId={activeProjectId}
      workspaceActions={workspaceActions}
      closeAction={closeButton}
      canInsertIntoNote={canInsertIntoNote}
      onInsertIntoNote={onInsertIntoNote}
      onSaveReady={registerSaveHandler}
      onTemplateApplyReady={registerTemplateHandler}
      onApplyTemplate={onTemplateApplied}
    />}
    {templatesOpen && <div className="northcharts-template-backdrop" onMouseDown={(event) => { if (event.currentTarget === event.target) setTemplatesOpen(false); }}>
      <aside className="northcharts-template-drawer" role="dialog" aria-modal="true" aria-label="Browse North Charts templates">
        <header className="northcharts-template-header">
          <div><span className="northcharts-template-eyebrow">NORTH CHARTS LIBRARY</span><h2>Templates</h2><p>Choose a starting point, then tailor it to your data.</p></div>
          <button type="button" className="text-close-button" aria-label="Close templates" onClick={() => setTemplatesOpen(false)}>Close.</button>
        </header>
        <div className="northcharts-template-tools">
          <label><Search size={15} /><input type="search" aria-label="Search templates" placeholder="Search templates and use cases" value={templateQuery} onChange={(event) => setTemplateQuery(event.target.value)} /></label>
          <select aria-label="Filter template category" value={templateCategory} onChange={(event) => setTemplateCategory(event.target.value)}>
            {templateCategories.map((category) => <option key={category}>{category}</option>)}
          </select>
        </div>
        <nav className="northcharts-template-tabs" aria-label="Template collections">
          {(Object.keys(templateViewLabels) as TemplateView[]).map((view) => <button key={view} type="button" className={templateView === view ? "active" : ""} aria-pressed={templateView === view} onClick={() => { setTemplateView(view); if (view === "mine") setTemplateCategory("All Templates"); }}>{templateViewLabels[view]}</button>)}
        </nav>
        <div className="northcharts-template-content">
          <div className="northcharts-template-results">
            {templateView === "mine" ? projects.map((project) => <article key={project.id} className="northcharts-template-card northcharts-saved-template">
              <div className="northcharts-template-thumb"><TemplateThumb id="revenue" /></div>
              <div><small>Saved project</small><strong>{project.name}</strong><p>{project.artefactCount} artefacts available as a starting point.</p></div>
              <button type="button" aria-label={`Create a project from ${project.name}`} onClick={async () => {
                if (!(await saveBeforeSwitch())) return;
                const source = await projectsApi.get(project.id);
                const copy = structuredClone(source.document);
                copy.name = `${copy.name.slice(0, 110)} copy`;
                await createProject(copy);
              }}><Copy size={14} /></button>
            </article>) : templateResults.map((item) => <article key={item.id} className={`northcharts-template-card ${selectedTemplateId === item.id ? "selected" : ""}`}>
              <button type="button" className="northcharts-template-select" onClick={() => setSelectedTemplateId(item.id)}>
                <span className="northcharts-template-thumb"><TemplateThumb id={item.id} /></span>
                <span className="northcharts-template-copy"><strong>{item.name}</strong><small>{item.category}</small></span>
              </button>
              <button type="button" className={`northcharts-template-favorite ${favoriteTemplates.includes(item.id) ? "active" : ""}`} aria-label={`${favoriteTemplates.includes(item.id) ? "Remove" : "Add"} ${item.name} ${favoriteTemplates.includes(item.id) ? "from" : "to"} favorites`} onClick={() => toggleFavorite(item.id)}><Star size={15} fill={favoriteTemplates.includes(item.id) ? "currentColor" : "none"} /></button>
            </article>)}
            {templateView === "mine" && projects.length === 0 && <p className="northcharts-template-empty">Saved projects will appear here as reusable starting points.</p>}
            {templateView !== "mine" && templateResults.length === 0 && <p className="northcharts-template-empty">No templates match this collection. Try another category or search.</p>}
          </div>
          {templateView !== "mine" && <section className="northcharts-template-detail" aria-label={`${selectedTemplate.name} template preview`}>
            <span className="northcharts-template-category">{selectedTemplate.category}</span>
            <h3>{selectedTemplate.name}</h3>
            <p>{selectedTemplate.description}</p>
            <div className="northcharts-template-large-preview"><TemplateThumb id={selectedTemplate.id} /></div>
            <div className="northcharts-template-tags">{selectedTemplate.tags.map((tag) => <span key={tag}>{tag}</span>)}</div>
            <button type="button" className="northcharts-template-primary" onClick={() => void switchTemplate(selectedTemplate.id)}><Plus size={14} /> Create new project</button>
            <button type="button" className="northcharts-template-secondary" onClick={() => applyTemplateToCurrent(templateDocumentFor(selectedTemplate.id), "add")}><Plus size={14} /> Add chart to current project</button>
            <button type="button" className="northcharts-template-secondary" onClick={() => applyTemplateToCurrent(templateDocumentFor(selectedTemplate.id), "replace")}><RotateCcw size={14} /> Replace current project</button>
            <p className="northcharts-template-footnote">Your existing project remains untouched unless you choose to replace it. Adding a chart preserves its current data and artefacts.</p>
          </section>}
        </div>
      </aside>
    </div>}
  </div>;
}
