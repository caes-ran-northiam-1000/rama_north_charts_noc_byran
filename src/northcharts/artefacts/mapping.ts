import type { ArtefactMapping, Dataset } from "@/data/types";
import type { ExtraSlot } from "@/data/validation";

const ROLE: Record<ExtraSlot["key"], "measure" | "category"> = {
  measure2: "measure",
  measure3: "measure",
  category2: "category",
};

/**
 * Chooses a complete mapping for a chart. Existing choices that are still valid
 * are kept; missing ones take the first unused field of the right kind. A slot
 * with no suitable field is left unset so validation can explain what to add.
 */
export function defaultMapping(
  dataset: Dataset,
  slots: readonly ExtraSlot[] = [],
  current?: Partial<ArtefactMapping>,
): ArtefactMapping | null {
  const valid = (id: string | undefined, role: "measure" | "category") =>
    id !== undefined && dataset.fields.some((f) => f.id === id && f.role === role);
  const first = (role: "measure" | "category", taken: Set<string>) =>
    dataset.fields.find((f) => f.role === role && !taken.has(f.id))?.id;

  const category = valid(current?.category, "category") ? current!.category! : first("category", new Set());
  const measure = valid(current?.measure, "measure") ? current!.measure! : first("measure", new Set());
  if (!category || !measure) return null;

  const mapping: ArtefactMapping = { category, measure };
  const takenMeasures = new Set([measure]);
  const takenCategories = new Set([category]);
  for (const slot of slots) {
    const role = ROLE[slot.key];
    const taken = role === "measure" ? takenMeasures : takenCategories;
    const existing = current?.[slot.key];
    const chosen = valid(existing, role) && !taken.has(existing!) ? existing : first(role, taken);
    if (chosen) {
      mapping[slot.key] = chosen;
      taken.add(chosen);
    }
  }
  // Keep unrelated optional choices so switching chart type and back loses nothing.
  for (const key of ["measure2", "measure3", "category2"] as const) {
    if (mapping[key] === undefined && valid(current?.[key], ROLE[key])) mapping[key] = current![key];
  }
  return mapping;
}

/** Renames every field reference after a dataset is copied with new field IDs. */
export function remapMapping(mapping: ArtefactMapping, fieldIds: ReadonlyMap<string, string>): ArtefactMapping {
  const swap = (id: string) => fieldIds.get(id) ?? id;
  const result: ArtefactMapping = { category: swap(mapping.category), measure: swap(mapping.measure) };
  if (mapping.measure2) result.measure2 = swap(mapping.measure2);
  if (mapping.measure3) result.measure3 = swap(mapping.measure3);
  if (mapping.category2) result.category2 = swap(mapping.category2);
  return result;
}
