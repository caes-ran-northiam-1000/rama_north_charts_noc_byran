import { useCallback, useEffect, useRef, useState } from "react";
import { projectsApi } from "@/api/projects";
import { ApiError } from "@/api/client";
import { ProjectDocumentSchema } from "@/data/schema";
import type { ProjectDocument } from "@/data/types";

export type SaveStatus = "saved" | "dirty" | "saving" | "error" | "conflict" | "offline";

interface Options {
  projectId: string;
  initialRevision: number;
  doc: ProjectDocument;
  isDirty: boolean;
  markSaved: (state: ProjectDocument) => void;
  autosaveMs?: number;
}

/**
 * Saves project documents with serialized writes and server revision checks.
 * A second save waits for the first and then persists any newer local edits.
 * Local state is never discarded because of a failed save or conflict.
 */
export function useProjectSync({ projectId, initialRevision, doc, isDirty, markSaved, autosaveMs = 3000 }: Options) {
  const [revision, setRevision] = useState(initialRevision);
  const [status, setStatus] = useState<SaveStatus>("saved");
  const [message, setMessage] = useState<string | null>(null);
  const docRef = useRef(doc);
  const revisionRef = useRef(revision);
  const dirtyRef = useRef(isDirty);
  const blockedRef = useRef(false);
  const inFlightRef = useRef<Promise<boolean> | null>(null);
  const persistedRef = useRef<ProjectDocument>(doc);
  docRef.current = doc;
  revisionRef.current = revision;
  dirtyRef.current = isDirty;

  const save = useCallback(async (): Promise<boolean> => {
    if (blockedRef.current) return false;
    if (!dirtyRef.current && !inFlightRef.current) {
      setStatus("saved");
      setMessage(null);
      return true;
    }

    const pending = inFlightRef.current;
    if (pending) {
      const completed = await pending;
      if (!completed || blockedRef.current) return false;
      if (docRef.current !== persistedRef.current) return save();
      return true;
    }

    const snapshot = docRef.current;
    const parsed = ProjectDocumentSchema.safeParse(snapshot);
    if (!parsed.success) {
      setStatus("error");
      setMessage(`Fix the highlighted problems before saving: ${parsed.error.issues[0]?.message ?? "invalid data"}`);
      return false;
    }

    const operation = (async (): Promise<boolean> => {
      setStatus("saving");
      setMessage(null);
      try {
        const saved = await projectsApi.saveDraft(projectId, revisionRef.current, snapshot);
        revisionRef.current = saved.revision;
        setRevision(saved.revision);
        persistedRef.current = snapshot;
        markSaved(snapshot);
        setStatus(docRef.current === snapshot ? "saved" : "dirty");
        return true;
      } catch (error) {
        if (error instanceof ApiError && error.isConflict) {
          blockedRef.current = true;
          setStatus("conflict");
          setMessage("This project was changed in another tab or window. Reload the latest version after exporting any local changes you need to keep.");
        } else if (error instanceof ApiError && error.status === 0) {
          setStatus("offline");
          setMessage(error.message);
        } else {
          setStatus("error");
          setMessage(error instanceof Error ? error.message : "Save failed.");
        }
        return false;
      }
    })();

    inFlightRef.current = operation;
    const result = await operation;
    if (inFlightRef.current === operation) inFlightRef.current = null;
    if (result && docRef.current !== snapshot && !blockedRef.current) return save();
    return result;
  }, [projectId, markSaved]);

  useEffect(() => {
    if (!isDirty || blockedRef.current) return;
    setStatus((current) => current === "saving" ? current : "dirty");
    const timer = window.setTimeout(() => { void save(); }, autosaveMs);
    return () => window.clearTimeout(timer);
  }, [doc, isDirty, save, autosaveMs]);

  useEffect(() => {
    const retryWhenOnline = () => {
      if (dirtyRef.current && !blockedRef.current) void save();
    };
    window.addEventListener("online", retryWhenOnline);
    return () => window.removeEventListener("online", retryWhenOnline);
  }, [save]);

  /** Called after a deliberate reload or named-version restore. */
  const getRevision = useCallback(() => revisionRef.current, []);

  const resumeAfterReload = useCallback((latestRevision: number, latestDocument: ProjectDocument) => {
    blockedRef.current = false;
    inFlightRef.current = null;
    revisionRef.current = latestRevision;
    persistedRef.current = latestDocument;
    docRef.current = latestDocument;
    setRevision(latestRevision);
    setStatus("saved");
    setMessage(null);
  }, []);

  return { revision, status, message, save, resumeAfterReload, getRevision };
}
