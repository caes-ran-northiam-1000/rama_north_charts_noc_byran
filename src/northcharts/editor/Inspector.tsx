import { ARTEFACTS, ARTEFACT_FAMILY_LABELS, getArtefact } from "@/artefacts/registry";
import { PALETTES } from "@/artefacts/palettes";
import type { Artefact, ArtefactStyle, ArtefactTypeId, PaletteId } from "@/data/types";
import { LIMITS } from "@/data/limits";

interface Props {
  artefact: Artefact | undefined;
  onChangeType: (type: ArtefactTypeId) => void;
  onChangeStyle: (patch: Partial<ArtefactStyle>, groupKey: string) => void;
  onChangeMapping: (patch: Partial<Artefact["mapping"]>) => void;
  categoryOptions: { id: string; name: string }[];
  measureOptions: { id: string; name: string }[];
}

export function Inspector({ artefact, onChangeType, onChangeStyle, onChangeMapping, categoryOptions, measureOptions }: Props) {
  if (!artefact) return <p className="status">Select a chart to edit its settings.</p>;
  const definition = getArtefact(artefact.type);
  const { style } = artefact;
  const supportsAxisBounds = new Set(["bar-vertical", "bar-horizontal", "bar-grouped", "bar-stacked", "line", "line-multi", "violin", "ecdf"]).has(artefact.type);
  const commitAxisBound = (key: "axisMin" | "axisMax", raw: string, input: HTMLInputElement) => {
    if (raw.trim() === "") {
      onChangeStyle(key === "axisMin" ? { axisMin: undefined } : { axisMax: undefined }, `style:${key}`);
      return;
    }
    const value = Number(raw);
    const other = key === "axisMin" ? style.axisMax : style.axisMin;
    if (!Number.isFinite(value) || (other !== undefined && (key === "axisMin" ? value >= other : value <= other))) {
      input.value = String(style[key] ?? "");
      return;
    }
    onChangeStyle(key === "axisMin" ? { axisMin: value } : { axisMax: value }, `style:${key}`);
  };

  return (
    <div className="stack">
      <label className="field">
        Chart type
        <select aria-label="Change chart type" value={artefact.type} onChange={(e) => onChangeType(e.target.value as ArtefactTypeId)}>
          {(Object.keys(ARTEFACT_FAMILY_LABELS) as Array<keyof typeof ARTEFACT_FAMILY_LABELS>).map((family) => {
            const items = ARTEFACTS.filter((d) => d.family === family);
            return items.length === 0 ? null : (
              <optgroup key={family} label={ARTEFACT_FAMILY_LABELS[family]}>
                {items.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.label}
                  </option>
                ))}
              </optgroup>
            );
          })}
        </select>
      </label>
      <p className="status" style={{ margin: 0 }}>{definition.description}</p>

      <label className="field">
        Title
        <input
          value={style.title}
          maxLength={LIMITS.maxNameLength}
          onChange={(e) => onChangeStyle({ title: e.target.value }, "style:title")}
        />
      </label>
      <label className="field">
        Subtitle / context
        <input
          value={style.subtitle ?? ""}
          maxLength={180}
          placeholder="Optional: period, segment or source context"
          onChange={(e) => onChangeStyle({ subtitle: e.target.value || undefined }, "style:subtitle")}
        />
      </label>

      <label className="field">
        {definition.fieldLabels?.category ?? "Labels (category)"}
        <select value={artefact.mapping.category} onChange={(e) => onChangeMapping({ category: e.target.value })}>
          {categoryOptions.map((f) => (
            <option key={f.id} value={f.id}>
              {f.name}
            </option>
          ))}
        </select>
      </label>

      <label className="field">
        {definition.fieldLabels?.measure ?? "Values (number)"}
        <select value={artefact.mapping.measure} onChange={(e) => onChangeMapping({ measure: e.target.value })}>
          {measureOptions.map((f) => (
            <option key={f.id} value={f.id}>
              {f.name}
            </option>
          ))}
        </select>
      </label>

      {(definition.slots ?? []).map((slot) => {
        const options = slot.key === "category2" ? categoryOptions : measureOptions;
        const value = artefact.mapping[slot.key] ?? "";
        return (
          <label className="field" key={slot.key}>
            {slot.label}
            {slot.required ? "" : " (optional)"}
            <select value={value} onChange={(e) => onChangeMapping({ [slot.key]: e.target.value || undefined })}>
              {!slot.required || value === "" ? <option value="">{slot.required ? "Choose a field…" : "None"}</option> : null}
              {options.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
            </select>
          </label>
        );
      })}

      {definition.options?.includes("trendline") ? (
        <label className="checkbox">
          <input
            type="checkbox"
            checked={style.trendline !== false}
            onChange={(e) => onChangeStyle({ trendline: e.target.checked }, "style:trendline")}
          />
          Show fitted line and R²
        </label>
      ) : null}

      {definition.options?.includes("referenceValue") ? (
        <label className="field">
          Reference value (no effect)
          {/* Uncontrolled so a half-typed "-" or "." is not rewritten while typing. */}
          <input
            key={artefact.id}
            type="number"
            step="any"
            defaultValue={style.referenceValue ?? 0}
            onChange={(e) => {
              const next = Number(e.target.value);
              if (e.target.value.trim() !== "" && Number.isFinite(next)) onChangeStyle({ referenceValue: next }, "style:reference");
            }}
          />
        </label>
      ) : null}

      {supportsAxisBounds ? (
        <details className="inspector-advanced">
          <summary>Axes and gridlines</summary>
          <div className="inspector-advanced-body">
            <div className="inspector-axis-fields">
              <label className="field">
                Axis minimum
                <input key={`${artefact.id}-axis-min-${style.axisMin ?? "auto"}`} type="number" step="any" defaultValue={style.axisMin ?? ""} placeholder="Automatic" onBlur={(event) => commitAxisBound("axisMin", event.currentTarget.value, event.currentTarget)} />
              </label>
              <label className="field">
                Axis maximum
                <input key={`${artefact.id}-axis-max-${style.axisMax ?? "auto"}`} type="number" step="any" defaultValue={style.axisMax ?? ""} placeholder="Automatic" onBlur={(event) => commitAxisBound("axisMax", event.currentTarget.value, event.currentTarget)} />
              </label>
            </div>
            <p className="status">Leave either value blank to infer it from the data. Bar charts retain a zero baseline.</p>
            <label className="checkbox">
              <input type="checkbox" checked={style.showGridlines !== false} onChange={(event) => onChangeStyle({ showGridlines: event.target.checked }, "style:gridlines")} />
              Show gridlines
            </label>
          </div>
        </details>
      ) : null}

      <label className="field">
        Colour palette
        <select
          value={style.palette}
          onChange={(e) => onChangeStyle({ palette: e.target.value as PaletteId }, "style:palette")}
        >
          {(Object.keys(PALETTES) as PaletteId[]).map((id) => (
            <option key={id} value={id}>
              {PALETTES[id].label}
            </option>
          ))}
        </select>
      </label>

      <label className="checkbox">
        <input
          type="checkbox"
          checked={style.legend}
          onChange={(e) => onChangeStyle({ legend: e.target.checked }, "style:legend")}
        />
        Show legend
      </label>

      <label className="checkbox">
        <input
          type="checkbox"
          checked={style.showValues}
          onChange={(e) => onChangeStyle({ showValues: e.target.checked }, "style:values")}
        />
        Show values
      </label>
    </div>
  );
}
