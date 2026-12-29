import limits from "./limits.json";

/** Limits shared with the API. Source of truth: packages/limits/limits.json. */
export const LIMITS = limits as {
  maxProjectBytes: number;
  maxRecordsPerDataset: number;
  maxDatasetsPerProject: number;
  maxFieldsPerDataset: number;
  maxArtefactsPerProject: number;
  maxItemsPerArtefact: number;
  maxLabelLength: number;
  maxNameLength: number;
  maxCellTextLength: number;
};
