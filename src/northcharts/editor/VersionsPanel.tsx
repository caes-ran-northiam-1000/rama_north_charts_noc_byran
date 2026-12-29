import { useCallback, useEffect, useState } from "react";
import { projectsApi, type VersionSummary } from "@/api/projects";
import { ApiError } from "@/api/client";

interface Props {
  projectId: string;
  onRestored: () => void | Promise<void>;
  onSaveRequested: () => Promise<boolean>;
  getRevision: () => number;
}

/** Named versions: save a milestone, list them, restore one as the new draft. */
export function VersionsPanel({ projectId, onRestored, onSaveRequested, getRevision }: Props) {
  const [versions, setVersions] = useState<VersionSummary[]>([]);
  const [label, setLabel] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(async () => {
    try {
      setVersions(await projectsApi.listVersions(projectId));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load versions.");
    }
  }, [projectId]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const saveVersion = async () => {
    const name = label.trim();
    if (!name) return;
    setBusy(true);
    setError(null);
    try {
      // Save the current work first, so the version matches what the user sees.
      const saved = await onSaveRequested();
      if (!saved) throw new Error("Save the project before creating a version.");
      await projectsApi.createVersion(projectId, name, getRevision());
      setLabel("");
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create the version.");
    } finally {
      setBusy(false);
    }
  };

  const restore = async (version: VersionSummary) => {
    if (!window.confirm(`Restore "${version.label}"? Your current draft is kept as "Before restore".`)) return;
    setBusy(true);
    setError(null);
    try {
      await projectsApi.restoreVersion(projectId, version.id);
      await onRestored();
      await refresh();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not restore the version.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="stack">
      <div className="row">
        <input
          aria-label="Version name"
          placeholder="Name this version"
          value={label}
          maxLength={120}
          onChange={(e) => setLabel(e.target.value)}
          style={{ flex: 1 }}
        />
        <button type="button" onClick={saveVersion} disabled={busy || !label.trim()}>
          Save version
        </button>
      </div>
      {error ? <p className="field-error" role="alert">{error}</p> : null}
      {versions.length === 0 ? <p className="status">No saved versions yet.</p> : null}
      <ul style={{ listStyle: "none", padding: 0, margin: 0, display: "grid", gap: 6 }}>
        {versions.map((version) => (
          <li key={version.id} className="row" style={{ justifyContent: "space-between" }}>
            <span>
              {version.label}
              <br />
              <span className="status">{new Date(version.createdAt).toLocaleString("en-GB")}</span>
            </span>
            <button type="button" onClick={() => restore(version)} disabled={busy}>
              Restore
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
