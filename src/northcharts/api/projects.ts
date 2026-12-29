import { ProjectDocumentSchema } from "@/data/schema";
import type { ProjectDocument } from "@/data/types";
import { LIMITS } from "@/data/limits";
import { newId } from "@/data/samples";
import { ApiError } from "./client";

export interface ProjectSummary {
  id: string;
  name: string;
  description: string | null;
  revision: number;
  artefactCount: number;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
}
export interface ProjectDetail extends ProjectSummary { document: ProjectDocument; }
export interface VersionSummary {
  id: string;
  projectId: string;
  label: string;
  note: string | null;
  createdAt: string;
}
interface StoredProject extends ProjectDetail {}
interface StoredVersion extends VersionSummary { document: ProjectDocument; }
interface StoredProjects { projects: StoredProject[]; versions: StoredVersion[]; }
export interface WorkspaceBackup {
  format: "northcharts.backup";
  formatVersion: 1;
  exportedAt: string;
  projects: StoredProject[];
  versions: StoredVersion[];
}

const LEGACY_STORAGE_KEY = "north1000:northcharts:v1";
const DATABASE_NAME = "northcharts-workspace";
const DATABASE_VERSION = 1;
const STORE_NAME = "workspace";
const STORE_KEY = "state";
const emptyStore = (): StoredProjects => ({ projects: [], versions: [] });
let databasePromise: Promise<IDBDatabase | null> | null = null;

/** Open one IndexedDB database for the whole workspace. Null means use legacy fallback storage. */
function openDatabase(): Promise<IDBDatabase | null> {
  if (databasePromise) return databasePromise;
  databasePromise = new Promise((resolve) => {
    if (typeof indexedDB === "undefined") { resolve(null); return; }
    try {
      const request = indexedDB.open(DATABASE_NAME, DATABASE_VERSION);
      request.onupgradeneeded = () => {
        const database = request.result;
        if (!database.objectStoreNames.contains(STORE_NAME)) database.createObjectStore(STORE_NAME);
      };
      request.onsuccess = () => {
        const database = request.result;
        database.onversionchange = () => database.close();
        resolve(database);
      };
      request.onerror = () => resolve(null);
      request.onblocked = () => resolve(null);
    } catch { resolve(null); }
  });
  return databasePromise;
}

function parseStoredValue(value: unknown): StoredProjects {
  if (!value || typeof value !== "object" ||
      !Array.isArray((value as StoredProjects).projects) ||
      !Array.isArray((value as StoredProjects).versions)) {
    throw new Error("NorthCharts storage has an unsupported format. Existing data has not been changed.");
  }
  return value as StoredProjects;
}

function readLegacyStore(): StoredProjects {
  try {
    const raw = localStorage.getItem(LEGACY_STORAGE_KEY);
    if (!raw) return emptyStore();
    let value: unknown;
    try { value = JSON.parse(raw); }
    catch { throw new Error("NorthCharts legacy browser storage is unreadable. The stored data has not been changed."); }
    return parseStoredValue(value);
  } catch (error) {
    if (error instanceof Error && (error.message.includes("unreadable") || error.message.includes("unsupported format"))) throw error;
    throw new Error("NorthCharts could not access browser storage. Check this browser's storage permissions.");
  }
}

function requestResult<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("IndexedDB request failed."));
  });
}

function writeIndexedDb(database: IDBDatabase, store: StoredProjects): Promise<void> {
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(STORE_NAME, "readwrite");
    transaction.objectStore(STORE_NAME).put(store, STORE_KEY);
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error ?? new Error("IndexedDB write failed."));
    transaction.onabort = () => reject(transaction.error ?? new Error("IndexedDB transaction was aborted."));
  });
}

/**
 * IndexedDB is the durable primary store. On first open, migrate the previous
 * localStorage document without deleting the legacy copy.
 */
async function readStore(): Promise<StoredProjects> {
  const database = await openDatabase();
  if (!database) return readLegacyStore();
  try {
    const transaction = database.transaction(STORE_NAME, "readonly");
    const stored = await requestResult<StoredProjects | undefined>(transaction.objectStore(STORE_NAME).get(STORE_KEY));
    if (stored) return parseStoredValue(stored);
    const legacy = readLegacyStore();
    await writeIndexedDb(database, legacy);
    return legacy;
  } catch (error) {
    if (error instanceof Error && (error.message.includes("unreadable") || error.message.includes("unsupported format"))) throw error;
    return readLegacyStore();
  }
}

async function writeStore(store: StoredProjects): Promise<void> {
  const database = await openDatabase();
  if (database) {
    try { await writeIndexedDb(database, store); return; }
    catch (error) {
      throw new Error("NorthCharts could not commit the workspace to IndexedDB: " + (error instanceof Error ? error.message : String(error)));
    }
  }
  try { localStorage.setItem(LEGACY_STORAGE_KEY, JSON.stringify(store)); }
  catch (error) {
    throw new Error("NorthCharts could not save this project in browser storage: " + (error instanceof Error ? error.message : String(error)));
  }
}

function validateDocument(document: ProjectDocument): ProjectDocument {
  const result = ProjectDocumentSchema.safeParse(document);
  if (!result.success) throw new Error("The NorthCharts project is invalid: " + (result.error.issues[0]?.message ?? "invalid project data"));
  const bytes = new TextEncoder().encode(JSON.stringify(result.data)).byteLength;
  if (bytes > LIMITS.maxProjectBytes) {
    throw new Error("This project is " + Math.ceil(bytes / 1024) + " KB. The per-project limit is " + Math.floor(LIMITS.maxProjectBytes / 1024) + " KB.");
  }
  return result.data as ProjectDocument;
}

function summary(project: StoredProject): ProjectSummary {
  const { document: _document, ...item } = project;
  return item;
}

function requireProject(store: StoredProjects, id: string): StoredProject {
  const project = store.projects.find((item) => item.id === id);
  if (!project || project.deletedAt) throw new ApiError(404, "PROJECT_NOT_FOUND", "This NorthCharts project does not exist or is in the trash.");
  return project;
}

function isProjectLike(value: unknown): value is StoredProject {
  if (!value || typeof value !== "object") return false;
  const item = value as Partial<StoredProject>;
  return typeof item.id === "string" && typeof item.name === "string" &&
    typeof item.revision === "number" && typeof item.createdAt === "string" &&
    typeof item.updatedAt === "string" && Boolean(item.document);
}

function validateBackup(value: unknown): WorkspaceBackup {
  if (!value || typeof value !== "object") throw new Error("This file is not a NorthCharts workspace backup.");
  const backup = value as Partial<WorkspaceBackup>;
  if (backup.format !== "northcharts.backup" || backup.formatVersion !== 1 ||
      !Array.isArray(backup.projects) || !Array.isArray(backup.versions)) {
    throw new Error("This is not a supported NorthCharts workspace backup (format version 1).");
  }
  if (backup.projects.length > 500 || backup.versions.length > 5000 || !backup.projects.every(isProjectLike)) {
    throw new Error("The workspace backup contains an invalid or excessive project list.");
  }
  const projects = backup.projects.map((project) => {
    const document = validateDocument(project.document);
    return { ...project, document, name: document.name, artefactCount: document.artefacts.length };
  });
  const projectIds = new Set(projects.map((project) => project.id));
  const versions = backup.versions.filter((version) =>
    version && typeof version.id === "string" && typeof version.projectId === "string" &&
    typeof version.label === "string" && typeof version.createdAt === "string" &&
    projectIds.has(version.projectId) && Boolean(version.document),
  ).map((version) => ({ ...version, document: validateDocument(version.document) }));
  return {
    format: "northcharts.backup",
    formatVersion: 1,
    exportedAt: typeof backup.exportedAt === "string" ? backup.exportedAt : new Date().toISOString(),
    projects, versions,
  };
}

export const projectsApi = {
  async list(query?: string, trashed = false): Promise<ProjectSummary[]> {
    const term = query?.trim().toLocaleLowerCase();
    return (await readStore()).projects
      .filter((project) => Boolean(project.deletedAt) === trashed)
      .filter((project) => !term || project.name.toLocaleLowerCase().includes(term))
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).map(summary);
  },

  async get(id: string): Promise<ProjectDetail> {
    return structuredClone(requireProject(await readStore(), id));
  },

  async create(name: string, document: ProjectDocument): Promise<ProjectDetail> {
    const store = await readStore();
    const timestamp = new Date().toISOString();
    const clean = validateDocument({ ...document, name: name.trim() || document.name });
    const project: StoredProject = {
      id: newId("project"), name: clean.name, description: null, revision: 1,
      artefactCount: clean.artefacts.length, createdAt: timestamp, updatedAt: timestamp,
      deletedAt: null, document: clean,
    };
    store.projects.push(project);
    await writeStore(store);
    return structuredClone(project);
  },

  async saveDraft(id: string, baseRevision: number, document: ProjectDocument): Promise<ProjectDetail> {
    const store = await readStore();
    const project = requireProject(store, id);
    if (project.revision !== baseRevision) throw new ApiError(409, "REVISION_CONFLICT", "This project changed since it was loaded. Reload the latest version before saving.");
    const clean = validateDocument(document);
    project.document = clean;
    project.name = clean.name;
    project.artefactCount = clean.artefacts.length;
    project.revision += 1;
    project.updatedAt = new Date().toISOString();
    await writeStore(store);
    return structuredClone(project);
  },

  async trash(id: string): Promise<void> {
    const store = await readStore();
    const project = requireProject(store, id);
    project.deletedAt = new Date().toISOString();
    await writeStore(store);
  },

  async restore(id: string): Promise<ProjectDetail> {
    const store = await readStore();
    const project = store.projects.find((item) => item.id === id && item.deletedAt);
    if (!project) throw new ApiError(404, "PROJECT_NOT_FOUND", "The NorthCharts project could not be restored.");
    project.deletedAt = null;
    project.updatedAt = new Date().toISOString();
    await writeStore(store);
    return structuredClone(project);
  },

  async listVersions(id: string): Promise<VersionSummary[]> {
    const store = await readStore();
    requireProject(store, id);
    return store.versions.filter((version) => version.projectId === id)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map(({ document: _document, ...version }) => version);
  },

  async createVersion(id: string, label: string, baseRevision: number, note?: string): Promise<VersionSummary> {
    const store = await readStore();
    const project = requireProject(store, id);
    if (project.revision !== baseRevision) throw new ApiError(409, "REVISION_CONFLICT", "This project changed since it was loaded. Reload before saving a version.");
    const version: StoredVersion = {
      id: newId("version"), projectId: id, label: label.trim(), note: note?.trim() || null,
      createdAt: new Date().toISOString(), document: structuredClone(project.document),
    };
    store.versions.push(version);
    await writeStore(store);
    const { document: _document, ...result } = version;
    return result;
  },

  async restoreVersion(id: string, versionId: string): Promise<ProjectDetail> {
    const store = await readStore();
    const project = requireProject(store, id);
    const version = store.versions.find((item) => item.projectId === id && item.id === versionId);
    if (!version) throw new ApiError(404, "VERSION_NOT_FOUND", "The saved project version could not be found.");
    store.versions.push({
      id: newId("version"), projectId: id, label: "Before restore", note: null,
      createdAt: new Date().toISOString(), document: structuredClone(project.document),
    });
    project.document = structuredClone(version.document);
    project.name = version.document.name;
    project.artefactCount = version.document.artefacts.length;
    project.revision += 1;
    project.updatedAt = new Date().toISOString();
    await writeStore(store);
    return structuredClone(project);
  },

  /** Portable backup contains every active/trashed project and its named versions. */
  async exportBackup(): Promise<WorkspaceBackup> {
    const store = await readStore();
    return structuredClone({
      format: "northcharts.backup", formatVersion: 1, exportedAt: new Date().toISOString(),
      projects: store.projects, versions: store.versions,
    });
  },

  /** Merge a verified backup without overwriting projects already in this browser. */
  async importBackup(input: unknown): Promise<{ projectsImported: number; versionsImported: number; skipped: number }> {
    const backup = validateBackup(input);
    const store = await readStore();
    const occupied = new Set(store.projects.map((project) => project.id));
    const importedProjectIds = new Set<string>();
    let imported = 0;
    let skipped = 0;
    for (const project of backup.projects) {
      if (occupied.has(project.id)) { skipped += 1; continue; }
      occupied.add(project.id);
      importedProjectIds.add(project.id);
      store.projects.push(structuredClone(project));
      imported += 1;
    }
    let versionCount = 0;
    const existingVersionIds = new Set(store.versions.map((version) => version.id));
    for (const version of backup.versions) {
      if (!importedProjectIds.has(version.projectId) || existingVersionIds.has(version.id)) continue;
      store.versions.push(structuredClone(version));
      existingVersionIds.add(version.id);
      versionCount += 1;
    }
    if (imported > 0 || versionCount > 0) await writeStore(store);
    return { projectsImported: imported, versionsImported: versionCount, skipped };
  },
};
