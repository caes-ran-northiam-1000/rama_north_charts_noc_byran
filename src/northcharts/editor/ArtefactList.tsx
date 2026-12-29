import { useMemo, useState } from "react";
import type { Artefact, ArtefactTypeId } from "@/data/types";
import { ARTEFACTS, ARTEFACT_FAMILY_LABELS } from "@/artefacts/registry";

interface Props {
  artefacts: Artefact[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  onAdd: (type: ArtefactTypeId) => void;
  onRemove: (id: string) => void;
}

const ICONS: Record<string, string> = {
  pie: "◔", donut: "◉", "bar-vertical": "▥", "bar-horizontal": "▤", lollipop: "●", histogram: "▁▃▇",
  line: "⌁", area: "◢", kpi: "▦", table: "▤", radar: "✧", funnel: "▽", waterfall: "▥", treemap: "▦",
  scatter: "∴", bubble: "◍", heatmap: "▩", bullet: "▬", boxplot: "⊟", "bar-error": "工", forest: "⊢", dumbbell: "⚬", pareto: "⛰", "bar-grouped": "▥", "bar-stacked": "▤", "line-multi": "⌁", violin: "◖", ecdf: "⌁",
};

export function ArtefactList({ artefacts, selectedId, onSelect, onAdd, onRemove }: Props) {
  const [choice, setChoice] = useState<ArtefactTypeId>("bar-vertical");
  const [filter, setFilter] = useState("");
  const available = useMemo(() => ARTEFACTS.filter((definition) =>
    `${definition.label} ${definition.description}`.toLowerCase().includes(filter.trim().toLowerCase()),
  ), [filter]);

  return (
    <div className="artefact-manager">
      <div className="row artefact-panel-heading">
        <h2>Artefacts</h2>
        <span className="artefact-count">{artefacts.length}</span>
      </div>
      {artefacts.length === 0 ? <p className="status">No artefacts yet. Add one below to begin.</p> : null}
      <ul className="artefact-list" aria-label="Charts in this project">
        {artefacts.map((artefact, index) => {
          const definition = ARTEFACTS.find((item) => item.id === artefact.type);
          return (
            <li key={artefact.id}>
              <button type="button" aria-pressed={artefact.id === selectedId} onClick={() => onSelect(artefact.id)} style={{ flex: 1 }}>
                <span className="artefact-icon" aria-hidden="true">{ICONS[artefact.type] ?? "◈"}</span>
                <span>{index + 1}. {definition?.label ?? artefact.type}</span>
              </button>
              <button type="button" className="artefact-remove" aria-label={`Remove chart ${index + 1}`} title="Remove artefact" onClick={() => onRemove(artefact.id)}>×</button>
            </li>
          );
        })}
      </ul>
      <div className="artefact-catalogue">
        <h2>Chart library</h2>
        <label className="field">Find an artefact
          <input type="search" aria-label="Find an artefact" value={filter} onChange={(event) => setFilter(event.target.value)} placeholder="Search chart types…" />
        </label>
        <label className="field">New artefact type
          <select aria-label="New chart type" value={choice} onChange={(event) => setChoice(event.target.value as ArtefactTypeId)}>
            {(Object.keys(ARTEFACT_FAMILY_LABELS) as Array<keyof typeof ARTEFACT_FAMILY_LABELS>).map((family) => {
              const items = available.filter((definition) => definition.family === family);
              return items.length === 0 ? null : (
                <optgroup key={family} label={ARTEFACT_FAMILY_LABELS[family]}>
                  {items.map((definition) => <option key={definition.id} value={definition.id}>{definition.label}</option>)}
                </optgroup>
              );
            })}
          </select>
        </label>
        <button type="button" className="primary artefact-add" onClick={() => onAdd(choice)} disabled={!available.some((definition) => definition.id === choice)}>＋ Add artefact</button>
      </div>
    </div>
  );
}
