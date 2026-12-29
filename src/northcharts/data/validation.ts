import type { Artefact, Dataset, ProjectDocument } from "./types";
import { LIMITS } from "./limits";

export type IssueSeverity = "error" | "warning";

export interface Issue {
  severity: IssueSeverity;
  /** Human-readable location, for example "Row 3, Revenue". */
  location: string;
  message: string;
  /** Set when the issue belongs to one cell, so the table can mark exactly that cell. */
  recordId?: string;
  fieldId?: string;
}

/** An extra field a chart needs beyond the label and the main number. */
export type SlotKey = "measure2" | "measure3" | "category2";

export interface ExtraSlot {
  key: SlotKey;
  /** Shown in the inspector and in messages, for example "Y values". */
  label: string;
  required: boolean;
  hint?: string;
}

export interface CategoricalPoint {
  label: string;
  value: number;
  /** Second number, when the chart declares a measure2 slot. */
  value2?: number;
  /** Third number, when the chart declares a measure3 slot. */
  value3?: number;
  /** Second label, when the chart declares a category2 slot. */
  group?: string;
}

export interface ValidationOptions {
  requireNonNegative: boolean;
  minPoints: number;
  slots?: readonly ExtraSlot[];
  /** Box plots, scatter plots and heatmaps legitimately repeat labels. */
  allowRepeatedLabels?: boolean;
}

const isFiniteNumber = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value);

const slotRole = (key: SlotKey): "measure" | "category" => (key === "category2" ? "category" : "measure");

/** Checks that an artefact can be drawn from its dataset. Returns all issues found. */
export function validateArtefact(dataset: Dataset, artefact: Artefact, options: ValidationOptions): Issue[] {
  const issues: Issue[] = [];
  const categoryField = dataset.fields.find((f) => f.id === artefact.mapping.category);
  const measureField = dataset.fields.find((f) => f.id === artefact.mapping.measure);

  if (!categoryField) {
    issues.push({ severity: "error", location: "Mapping", message: "Choose a category field." });
  }
  if (!measureField) {
    issues.push({ severity: "error", location: "Mapping", message: "Choose a measure field." });
  }

  // Extra slots: resolve each one to a real field of the right kind.
  const slots = options.slots ?? [];
  const activeSlots: Array<{ slot: ExtraSlot; field: Dataset["fields"][number] }> = [];
  for (const slot of slots) {
    const id = artefact.mapping[slot.key];
    const field = id ? dataset.fields.find((f) => f.id === id) : undefined;
    if (field && field.role === slotRole(slot.key)) {
      activeSlots.push({ slot, field });
    } else if (slot.required) {
      const kind = slotRole(slot.key) === "measure" ? "number" : "label";
      issues.push({
        severity: "error",
        location: "Mapping",
        message: `Choose a ${kind} field for ${slot.label.toLowerCase()}. ${slot.hint ?? ""}`.trim(),
      });
    }
  }
  if (!categoryField || !measureField || issues.some((i) => i.severity === "error")) return issues;

  if (dataset.records.length > LIMITS.maxRecordsPerDataset) {
    issues.push({
      severity: "error",
      location: "Dataset",
      message: `A dataset can hold at most ${LIMITS.maxRecordsPerDataset} rows.`,
    });
  }

  const seen = new Map<string, number>();
  let rowNumber = 0;
  for (const record of dataset.records) {
    rowNumber += 1;
    const label = record.values[categoryField.id];
    const value = record.values[measureField.id];

    if (typeof label !== "string" || label.trim() === "") {
      issues.push({
        severity: "error",
        location: `Row ${rowNumber}, ${categoryField.name}`,
        message: "The label is blank.",
        recordId: record.id,
        fieldId: categoryField.id,
      });
    } else {
      seen.set(label, (seen.get(label) ?? 0) + 1);
    }

    const cell = { recordId: record.id, fieldId: measureField.id };
    if (value === null || value === undefined || value === "") {
      issues.push({
        severity: "warning",
        location: `Row ${rowNumber}, ${measureField.name}`,
        message: "No value. This row will not be drawn.",
        ...cell,
      });
    } else if (!isFiniteNumber(value)) {
      issues.push({
        severity: "error",
        location: `Row ${rowNumber}, ${measureField.name}`,
        message: `"${String(value)}" is not a number.`,
        ...cell,
      });
    } else if (options.requireNonNegative && value < 0) {
      issues.push({
        severity: "error",
        location: `Row ${rowNumber}, ${measureField.name}`,
        message: "Negative values cannot be shown in this chart.",
        ...cell,
      });
    }

    for (const { slot, field } of activeSlots) {
      const extra = record.values[field.id];
      const extraCell = { recordId: record.id, fieldId: field.id };
      const blank = extra === null || extra === undefined || extra === "";
      if (blank) {
        if (slot.required) {
          issues.push({
            severity: "warning",
            location: `Row ${rowNumber}, ${field.name}`,
            message: "No value. This row will not be drawn.",
            ...extraCell,
          });
        }
      } else if (slotRole(slot.key) === "measure" && !isFiniteNumber(extra)) {
        issues.push({
          severity: "error",
          location: `Row ${rowNumber}, ${field.name}`,
          message: `"${String(extra)}" is not a number.`,
          ...extraCell,
        });
      }
    }
  }

  if (!options.allowRepeatedLabels) {
    for (const [label, count] of seen) {
      if (count > 1) {
        issues.push({
          severity: "warning",
          location: `"${label}"`,
          message: `This label appears ${count} times. Each row is drawn separately.`,
        });
      }
    }
  }

  const points = toPoints(dataset, artefact, slots);
  if (points.length < options.minPoints) {
    issues.push({
      severity: "error",
      location: "Data",
      message: `This chart needs at least ${options.minPoints} rows with a label and a number.`,
    });
  }
  if (points.length > LIMITS.maxItemsPerArtefact) {
    issues.push({
      severity: "error",
      location: "Data",
      message: `This chart can show at most ${LIMITS.maxItemsPerArtefact} items.`,
    });
  }
  if (options.requireNonNegative && points.length > 0 && points.reduce((s, p) => s + p.value, 0) === 0) {
    issues.push({
      severity: "error",
      location: "Data",
      message: "All values are zero, so there is nothing to show.",
    });
  }

  return issues;
}

/**
 * Turns a dataset into drawable points, skipping rows that cannot be drawn.
 * Only the slots the chart declares are read; a required slot with no usable
 * value drops the row, an optional one just stays undefined.
 */
export function toPoints(dataset: Dataset, artefact: Artefact, slots: readonly ExtraSlot[] = []): CategoricalPoint[] {
  const { category, measure } = artefact.mapping;
  const points: CategoricalPoint[] = [];
  for (const record of dataset.records) {
    const label = record.values[category];
    const value = record.values[measure];
    if (!(typeof label === "string" && label.trim() !== "" && isFiniteNumber(value))) continue;

    const point: CategoricalPoint = { label: label.trim(), value };
    let usable = true;
    for (const slot of slots) {
      const fieldId = artefact.mapping[slot.key];
      const raw = fieldId ? record.values[fieldId] : undefined;
      if (slot.key === "category2") {
        if (typeof raw === "string" && raw.trim() !== "") point.group = raw.trim();
        else if (slot.required) usable = false;
      } else if (isFiniteNumber(raw)) {
        if (slot.key === "measure2") point.value2 = raw;
        else point.value3 = raw;
      } else if (slot.required) {
        usable = false;
      }
    }
    if (usable) points.push(point);
  }
  return points;
}

export function hasErrors(issues: Issue[]): boolean {
  return issues.some((issue) => issue.severity === "error");
}

export function findArtefactDataset(document: ProjectDocument, artefact: Artefact): Dataset | undefined {
  return document.datasets.find((d) => d.id === artefact.datasetId);
}
