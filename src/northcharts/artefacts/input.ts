import type { Artefact, Dataset } from "@/data/types";
import { toPoints, type ValidationOptions } from "@/data/validation";
import type { ArtefactDefinition, AxisInfo, MappingKey, RenderInput } from "./types";

const KEYS: readonly MappingKey[] = ["category", "measure", "measure2", "measure3", "category2"];

/** The one place a dataset + mapping becomes chart input. Used by the preview, export and tests. */
export function buildRenderInput(dataset: Dataset, artefact: Artefact, definition: ArtefactDefinition): RenderInput {
  const axes: Partial<Record<MappingKey, AxisInfo>> = {};
  for (const key of KEYS) {
    const id = artefact.mapping[key];
    const field = id ? dataset.fields.find((f) => f.id === id) : undefined;
    if (field) axes[key] = { name: field.name, unit: field.unit ?? "" };
  }
  return {
    points: toPoints(dataset, artefact, definition.slots ?? []),
    unit: axes.measure?.unit ?? "",
    style: artefact.style,
    axes,
  };
}

/** Validation settings for a chart type, so the preview, the cell markers and tests always agree. */
export function validationOptionsFor(definition: ArtefactDefinition): ValidationOptions {
  return {
    requireNonNegative: definition.requireNonNegative,
    minPoints: definition.minPoints,
    slots: definition.slots,
    allowRepeatedLabels: definition.allowRepeatedLabels,
  };
}
