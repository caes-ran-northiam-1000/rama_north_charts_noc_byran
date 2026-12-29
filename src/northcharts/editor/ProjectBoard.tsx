import { useMemo } from "react";
import { getArtefact } from "@/artefacts/registry";
import { buildRenderInput, validationOptionsFor } from "@/artefacts/input";
import { hasErrors, validateArtefact } from "@/data/validation";
import type { Artefact, Dataset, ProjectDocument } from "@/data/types";

const BOARD_SIZE = { width: 480, height: 300 } as const;

interface Props {
  artefacts: Artefact[];
  datasets: Dataset[];
  onOpen: (artefactId: string) => void;
}

/** A live, read-only overview of every chart in the current project. */
export function ProjectBoard({ artefacts, datasets, onOpen }: Props) {
  const cards = useMemo(() => artefacts.map((artefact) => {
    const dataset = datasets.find((item) => item.id === artefact.datasetId);
    const definition = getArtefact(artefact.type);
    if (!dataset) {
      return { artefact, label: definition.label, datasetName: "Missing dataset", element: null, issue: "This chart refers to a dataset that is no longer available." };
    }
    const issues = validateArtefact(dataset, artefact, validationOptionsFor(definition));
    if (hasErrors(issues)) {
      return { artefact, label: definition.label, datasetName: dataset.name, element: null, issue: issues.find((item) => item.severity === "error")?.message ?? "Fix the data mapping to render this chart." };
    }
    try {
      return {
        artefact,
        label: definition.label,
        datasetName: dataset.name,
        element: definition.render(buildRenderInput(dataset, artefact, definition), BOARD_SIZE),
        issue: null,
      };
    } catch {
      return { artefact, label: definition.label, datasetName: dataset.name, element: null, issue: "This chart could not be rendered from its current data." };
    }
  }), [artefacts, datasets]);

  if (artefacts.length === 0) {
    return <div className="project-board-empty"><strong>Your project board is empty.</strong><span>Add a chart from the library to see the project take shape here.</span></div>;
  }

  return (
    <div className="project-board" aria-label="Project chart board">
      {cards.map(({ artefact, label, datasetName, element, issue }, index) => (
        <article className="project-board-card" key={artefact.id}>
          <header className="project-board-card-header">
            <div>
              <strong>{artefact.style.title.trim() || label}</strong>
              <span>{label} · {datasetName}</span>
            </div>
            <button type="button" onClick={() => onOpen(artefact.id)} aria-label={`Edit chart ${index + 1}: ${artefact.style.title || label}`}>Edit chart</button>
          </header>
          <div className={issue ? "project-board-artwork is-invalid" : "project-board-artwork"}>
            {element ?? <p role="status">{issue}</p>}
          </div>
        </article>
      ))}
    </div>
  );
}
