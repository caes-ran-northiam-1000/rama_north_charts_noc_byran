import type { Artefact, ArtefactMapping, ArtefactTypeId, Dataset } from "@/data/types";
import { getArtefact } from "@/artefacts/registry";
import { buildRenderInput } from "@/artefacts/input";

interface Props {
  type: ArtefactTypeId;
  dataset: Dataset;
  mapping: ArtefactMapping;
  onCancel: () => void;
  onCreate: () => void;
}

function displayValue(value: string | number | null): string {
  if (value === null) return "—";
  return typeof value === "number" ? new Intl.NumberFormat("en-US", { maximumFractionDigits: 3 }).format(value) : value;
}

export function AddArtefactDialog({ type, dataset, mapping, onCancel, onCreate }: Props) {
  const definition = getArtefact(type);
  const artefact: Artefact = {
    id: "artefact-preview",
    type,
    datasetId: dataset.id,
    mapping,
    style: { title: definition.label, palette: "indigo", legend: false, showValues: true },
  };
  const chartPreview = definition.render(buildRenderInput(dataset, artefact, definition), { width: 420, height: 250 });

  return (
    <div
      className="northcharts-add-artefact-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onCancel();
      }}
    >
      <section
        className="northcharts-add-artefact-dialog"
        role="dialog"
        aria-modal="true"
        aria-label={`Add ${definition.label} artefact`}
        onKeyDown={(event) => {
          if (event.key === "Escape") onCancel();
        }}
      >
        <header className="northcharts-add-artefact-header">
          <div>
            <span className="eyebrow">CHART DESIGN · DATA STRUCTURE</span>
            <h2>Add {definition.label}</h2>
            <p>{definition.description}</p>
          </div>
          <button type="button" onClick={onCancel} autoFocus aria-label="Close Add artefact">
            Close
          </button>
        </header>

        <div className="northcharts-add-artefact-content">
          <section className="northcharts-add-artefact-preview" aria-label={`${definition.label} preview`}>
            <div className="northcharts-add-artefact-section-heading">
              <strong>CHART PREVIEW</strong>
              <span>{definition.family.replace(/-/g, " ")}</span>
            </div>
            {chartPreview}
          </section>

          <section className="northcharts-add-artefact-data" aria-label="Compatible sample dataset">
            <div className="northcharts-add-artefact-section-heading">
              <strong>DATA STRUCTURE</strong>
              <span>{dataset.records.length} sample rows</span>
            </div>
            <h3>{dataset.name}</h3>
            <ul className="northcharts-add-artefact-fields">
              {dataset.fields.map((field) => {
                const mappedAs = Object.entries(mapping).flatMap(([key, id]) => {
                  if (id !== field.id) return [];
                  if (key === "category") return [definition.fieldLabels?.category ?? "Category"];
                  if (key === "measure") return [definition.fieldLabels?.measure ?? "Measure"];
                  return [definition.slots?.find((slot) => slot.key === key)?.label ?? key];
                });
                return (
                  <li key={field.id}>
                    <strong>{field.name}</strong>
                    <span>{field.role === "category" ? "Category / label" : "Measure / number"}</span>
                    <small>{mappedAs.length ? `Used as ${mappedAs.join(", ")}` : "Available data field"}</small>
                  </li>
                );
              })}
            </ul>

            <div className="northcharts-add-artefact-table-wrap">
              <table aria-label={`${definition.label} sample values`}>
                <thead>
                  <tr>{dataset.fields.map((field) => <th key={field.id} scope="col">{field.name}</th>)}</tr>
                </thead>
                <tbody>
                  {dataset.records.slice(0, 5).map((record) => (
                    <tr key={record.id}>
                      {dataset.fields.map((field) => <td key={field.id}>{displayValue(record.values[field.id] ?? null)}</td>)}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="northcharts-add-artefact-note">
              This independent sample dataset is tailored to this chart and will open in Data Studio after creation. You can edit it or import your own data there.
            </p>
          </section>
        </div>

        <footer className="northcharts-add-artefact-actions">
          <button type="button" onClick={onCancel}>Cancel</button>
          <button type="button" className="primary" onClick={onCreate}>Create artefact</button>
        </footer>
      </section>
    </div>
  );
}
