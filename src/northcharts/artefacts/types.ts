import type { ReactElement } from "react";
import type { ArtefactStyle, ArtefactTypeId } from "@/data/types";
import type { CategoricalPoint, ExtraSlot } from "@/data/validation";
import type { Size } from "./geometry";

export interface AxisInfo {
  name: string;
  unit: string;
}

export type MappingKey = "category" | "measure" | "measure2" | "measure3" | "category2";

export interface RenderInput {
  points: CategoricalPoint[];
  /** Unit of the main measure. */
  unit: string;
  style: ArtefactStyle;
  /** Field names and units for every mapped field, used for axis titles and captions. */
  axes?: Partial<Record<MappingKey, AxisInfo>>;
}

/** Optional per-chart controls the inspector can show. */
export type ArtefactOption = "trendline" | "referenceValue";

export type ArtefactFamily =
  | "part-to-whole"
  | "comparison"
  | "change-over-time"
  | "metrics"
  | "distribution"
  | "relationship"
  | "uncertainty"
  | "flow"
  | "multi-series";

/**
 * Everything the editor needs to offer a chart type. Definitions are pure:
 * the same input and size always produce the same SVG.
 */
export interface ArtefactDefinition {
  id: ArtefactTypeId;
  label: string;
  family: ArtefactFamily;
  description: string;
  /** Pie-like charts cannot show negative values. */
  requireNonNegative: boolean;
  minPoints: number;
  /** Extra fields beyond label + value (second number, size, second label). */
  slots?: readonly ExtraSlot[];
  /** Inspector names for the two core fields when "Labels / Values" would be misleading. */
  fieldLabels?: { category?: string; measure?: string };
  options?: readonly ArtefactOption[];
  /** True where repeated labels are meaningful (groups, replicates, heatmap rows). */
  allowRepeatedLabels?: boolean;
  render(input: RenderInput, size: Size): ReactElement;
  describe(input: RenderInput): string;
}
