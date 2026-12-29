import { useMemo, type ReactElement, type RefObject } from "react";
import { getArtefact } from "@/artefacts/registry";
import type { Size } from "@/artefacts/geometry";
import type { Artefact, Dataset } from "@/data/types";
import { buildRenderInput, validationOptionsFor } from "@/artefacts/input";
import { hasErrors, validateArtefact, type Issue } from "@/data/validation";

export const PREVIEW_SIZE: Size = { width: 640, height: 420 };

export interface PreviewResult {
  element: ReactElement | null;
  issues: Issue[];
  stale: boolean;
}

/**
 * Builds the chart for an artefact. When the current data has errors, the last
 * valid chart stays on screen and is marked stale, so an in-progress edit never
 * blanks the preview.
 */
export function usePreview(
  artefact: Artefact | undefined,
  dataset: Dataset | undefined,
  lastValid: RefObject<{ key: string; element: ReactElement } | null>,
  previewKey: string,
  lastValidWriter: (element: ReactElement) => void,
): PreviewResult {
  return useMemo(() => {
    if (!artefact || !dataset) return { element: null, issues: [], stale: false };
    const definition = getArtefact(artefact.type);
    const issues = validateArtefact(dataset, artefact, validationOptionsFor(definition));
    if (hasErrors(issues)) {
      const previous = lastValid.current?.key === previewKey ? lastValid.current.element : null;
      return { element: previous, issues, stale: previous !== null };
    }
    const element = definition.render(buildRenderInput(dataset, artefact, definition), PREVIEW_SIZE);
    lastValidWriter(element);
    return { element, issues, stale: false };
    // lastValid is a keyed ref; reading it here is intentional.
  }, [artefact, dataset, previewKey, lastValidWriter]);
}

interface Props {
  artefact: Artefact | undefined;
  dataset: Dataset | undefined;
  result: PreviewResult;
  containerRef: RefObject<HTMLDivElement | null>;
}

export function Preview({ artefact, dataset, result, containerRef }: Props) {
  if (!artefact || !dataset) {
    return <p className="status">Select a chart to see it here.</p>;
  }
  return (
    <div>
      {result.stale ? (
        <p className="status" role="status">
          Showing the last valid version. Fix the issues below to update the chart.
        </p>
      ) : null}
      <div className="preview" ref={containerRef}>
        {result.element ?? <p className="status">Nothing to show yet.</p>}
      </div>
      {result.issues.length > 0 ? (
        <ul className="issues" aria-label="Chart issues">
          {result.issues.slice(0, 8).map((issue, index) => (
            <li key={index} className={issue.severity}>
              <strong>{issue.location}:</strong> {issue.message}
            </li>
          ))}
          {result.issues.length > 8 ? <li>{result.issues.length - 8} more issues. See the data table.</li> : null}
        </ul>
      ) : null}
    </div>
  );
}
