import { useCallback, useReducer, useState } from "react";
import type { ProjectDocument } from "@/data/types";
import { History } from "@/history/engine";

export interface DocumentHistory {
  doc: ProjectDocument;
  canUndo: boolean;
  canRedo: boolean;
  isDirty: boolean;
  /** Apply an edit. Edits sharing a groupKey within the grouping window become one undo step. */
  edit: (updater: (doc: ProjectDocument) => ProjectDocument, groupKey?: string) => void;
  undo: () => void;
  redo: () => void;
  markSaved: (state: ProjectDocument) => void;
  reset: (state: ProjectDocument) => void;
}

/** React binding for the History engine. Re-renders whenever the history changes. */
export function useDocumentHistory(initial: ProjectDocument): DocumentHistory {
  const [history] = useState(() => new History<ProjectDocument>(initial, 200, 800));
  const [, bump] = useReducer((n: number) => n + 1, 0);

  const edit = useCallback<DocumentHistory["edit"]>(
    (updater, groupKey) => {
      const next = updater(history.present);
      if (next === history.present) return;
      history.commit(next, { groupKey });
      bump();
    },
    [history],
  );

  const undo = useCallback(() => {
    if (history.undo()) bump();
  }, [history]);

  const redo = useCallback(() => {
    if (history.redo()) bump();
  }, [history]);

  const markSaved = useCallback(
    (state: ProjectDocument) => {
      history.markSaved(state);
      bump();
    },
    [history],
  );

  const reset = useCallback(
    (state: ProjectDocument) => {
      history.reset(state);
      bump();
    },
    [history],
  );

  return {
    doc: history.present,
    canUndo: history.canUndo,
    canRedo: history.canRedo,
    isDirty: history.isDirty,
    edit,
    undo,
    redo,
    markSaved,
    reset,
  };
}
