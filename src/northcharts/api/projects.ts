import { ProjectDocumentSchema } from "@/data/schema";
import type { ProjectDocument } from "@/data/types";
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

export interface ProjectDetail extends ProjectSummary {
  document: ProjectDocument;
}

export interface VersionSummary {
  id: string;
  projectId: string;
  label: string;
  note: string | null;
  createdAt: string;
}

interface StoredProject extends ProjectDetail {}
interface StoredVersion extends VersionSummary {
  document: ProjectDocument;
}
interface StoredProjects {
  projects: StoredProject[];
  versions: StoredVersion[];
}

const STORAGE_KEY = "north1000:northcharts:v1";
const emptyStore = (): StoredProjects => ({ projects: [], versions: [] });

function readStore(): StoredProjects {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (!raw) return emptyStore();
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    throw new Error("North Charts project storage is unreadable. The stored data has not been changed.");
  }
  if (!value || typeof value !== "object" || !Array.isArray((value as StoredProjects).projects) || !Array.isArray((value as StoredProjects).versions)) {
    throw new Error("North Charts project storage has an unsupported format. The stored data has not been changed.");
  }
  return value as StoredProjects;
}

function writeStore(store: StoredProjects): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
  } catch (error) {
    throw new Error(`North Charts could not save this project locally: ${error instanceof Error ? error.message : String(error)}`);
  }
}

function validateDocument(document: ProjectDocument): ProjectDocument {
  const result = ProjectDocumentSchema.safeParse(document);
  if (!result.success) throw new Error(`The North Charts project is invalid: ${result.error.issues[0]?.message ?? "invalid project data"}`);
  return result.data as ProjectDocument;
}

function summary(project: StoredProject): ProjectSummary {
  const { document: _document, ...item } = project;
  return item;
}

function requireProject(store: StoredProjects, id: string): StoredProject {
  const project = store.projects.find((item) => item.id === id);
  if (!project || project.deletedAt) throw new ApiError(404, "PROJECT_NOT_FOUND", "This North Charts project does not exist or is in the trash.");
  return project;
}

export const projectsApi = {
  async list(query?: string, trashed = false): Promise<ProjectSummary[]> {
    const term = query?.trim().toLocaleLowerCase();
    return readStore().projects
      .filter((project) => Boolean(project.deletedAt) === trashed)
      .filter((project) => !term || project.name.toLocaleLowerCase().includes(term))
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      .map(summary);
  },

  async get(id: string): Promise<ProjectDetail> {
    const project = requireProject(readStore(), id);
    return structuredClone(project);
  },

  async create(name: string, document: ProjectDocument): Promise<ProjectDetail> {
    const store = readStore();
    const timestamp = new Date().toISOString();
    const clean = validateDocument({ ...document, name: name.trim() || document.name });
    const project: StoredProject = {
      id: newId("project"),
      name: clean.name,
      description: null,
      revision: 1,
      artefactCount: clean.artefacts.length,
      createdAt: timestamp,
      updatedAt: timestamp,
      deletedAt: null,
      document: clean,
    };
    store.projects.push(project);
    writeStore(store);
    return structuredClone(project);
  },

  async saveDraft(id: string, baseRevision: number, document: ProjectDocument): Promise<ProjectDetail> {
    const store = readStore();
    const project = requireProject(store, id);
    if (project.revision !== baseRevision) {
      throw new ApiError(409, "REVISION_CONFLICT", "This project changed since it was loaded. Reload the latest version before saving.");
    }
    const clean = validateDocument(document);
    project.document = clean;
    project.name = clean.name;
    project.artefactCount = clean.artefacts.length;
    project.revision += 1;
    project.updatedAt = new Date().toISOString();
    writeStore(store);
    return structuredClone(project);
  },

  async trash(id: string): Promise<void> {
    const store = readStore();
    const project = requireProject(store, id);
    project.deletedAt = new Date().toISOString();
    writeStore(store);
  },

  async restore(id: string): Promise<ProjectDetail> {
    const store = readStore();
    const project = store.projects.find((item) => item.id === id && item.deletedAt);
    if (!project) throw new ApiError(404, "PROJECT_NOT_FOUND", "The North Charts project could not be restored.");
    project.deletedAt = null;
    project.updatedAt = new Date().toISOString();
    writeStore(store);
    return structuredClone(project);
  },

  async listVersions(id: string): Promise<VersionSummary[]> {
    const store = readStore();
    requireProject(store, id);
    return store.versions
      .filter((version) => version.projectId === id)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map(({ document: _document, ...version }) => version);
  },

  async createVersion(id: string, label: string, baseRevision: number, note?: string): Promise<VersionSummary> {
    const store = readStore();
    const project = requireProject(store, id);
    if (project.revision !== baseRevision) {
      throw new ApiError(409, "REVISION_CONFLICT", "This project changed since it was loaded. Reload before saving a version.");
    }
    const version: StoredVersion = {
      id: newId("version"),
      projectId: id,
      label: label.trim(),
      note: note?.trim() || null,
      createdAt: new Date().toISOString(),
      document: structuredClone(project.document),
    };
    store.versions.push(version);
    writeStore(store);
    const { document: _document, ...result } = version;
    return result;
  },

  async restoreVersion(id: string, versionId: string): Promise<ProjectDetail> {
    const store = readStore();
    const project = requireProject(store, id);
    const version = store.versions.find((item) => item.projectId === id && item.id === versionId);
    if (!version) throw new ApiError(404, "VERSION_NOT_FOUND", "The saved project version could not be found.");
    store.versions.push({
      id: newId("version"),
      projectId: id,
      label: "Before restore",
      note: null,
      createdAt: new Date().toISOString(),
      document: structuredClone(project.document),
    });
    project.document = structuredClone(version.document);
    project.name = version.document.name;
    project.artefactCount = version.document.artefacts.length;
    project.revision += 1;
    project.updatedAt = new Date().toISOString();
    writeStore(store);
    return structuredClone(project);
  },
};
