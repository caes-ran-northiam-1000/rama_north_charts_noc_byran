/** Domain model shared by the editor, the artefacts, and the project file. */

export const PROJECT_FORMAT = "northcharts.project" as const;
export const PROJECT_FORMAT_VERSION = 1 as const;

export type FieldRole = "category" | "measure";
export type FieldDataType = "text" | "number" | "date" | "boolean" | "identifier";

export interface Field {
  id: string;
  name: string;
  role: FieldRole;
  /** Semantic type inferred on import; kept separate from chart role for IDs and dates. */
  dataType?: FieldDataType;
  unit?: string;
}

export type CellValue = string | number | null;

export interface DataRecord {
  id: string;
  values: Record<string, CellValue>;
}

export interface Dataset {
  id: string;
  name: string;
  fields: Field[];
  records: DataRecord[];
}

/**
 * The single list of artefact IDs. The type, the project-file schema and the
 * registry completeness check all derive from it, so a new chart cannot be
 * added to one place and forgotten in another.
 */
export const ARTEFACT_TYPE_IDS = [
  "pie", "donut", "bar-vertical", "bar-horizontal", "lollipop", "line", "area",
  "kpi", "table", "radar", "funnel", "waterfall", "treemap", "histogram",
  "scatter", "bubble", "heatmap", "bullet", "boxplot", "bar-error", "forest",
  "dumbbell", "pareto", "bar-grouped", "bar-stacked", "line-multi", "violin", "ecdf",
] as const;

export type ArtefactTypeId = (typeof ARTEFACT_TYPE_IDS)[number];

export type PaletteId = "indigo" | "okabe-ito" | "slate" | "monochrome" | "tol-bright" | "pastel";

export interface ArtefactStyle {
  title: string;
  /** Optional editorial context displayed directly below the chart title. */
  subtitle?: string;
  palette: PaletteId;
  legend: boolean;
  showValues: boolean;
  /** Scatter: draw a least-squares fit with R². Defaults to on. */
  trendline?: boolean;
  /** Forest plot: the "no effect" value (0 for differences, 1 for ratios). */
  referenceValue?: number;
  /** Optional explicit primary-axis bounds. When omitted, a readable range is inferred. */
  axisMin?: number;
  axisMax?: number;
  showGridlines?: boolean;
}

/**
 * Which dataset fields feed a chart. category and measure are always present;
 * the others are used only by artefacts that declare the matching slot.
 */
export interface ArtefactMapping {
  category: string;
  measure: string;
  /** Second number: scatter/bubble y, bullet target, error size, dumbbell "to". */
  measure2?: string;
  /** Third number: bubble size. */
  measure3?: string;
  /** Second label: heatmap columns. */
  category2?: string;
}

export interface Artefact {
  id: string;
  type: ArtefactTypeId;
  datasetId: string;
  mapping: ArtefactMapping;
  style: ArtefactStyle;
}

export interface ProjectDocument {
  format: typeof PROJECT_FORMAT;
  formatVersion: typeof PROJECT_FORMAT_VERSION;
  name: string;
  datasets: Dataset[];
  artefacts: Artefact[];
}
