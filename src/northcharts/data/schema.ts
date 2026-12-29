import { z } from "zod";
import { LIMITS } from "./limits";
import { ARTEFACT_TYPE_IDS } from "./types";

const Id = z.string().min(1).max(64);
const Text = (max: number) => z.string().max(max);

const FieldSchema = z.object({
  id: Id,
  name: z.string().trim().min(1).max(LIMITS.maxNameLength),
  role: z.enum(["category", "measure"]),
  dataType: z.enum(["text", "number", "date", "boolean", "identifier"]).optional(),
  unit: Text(20).optional(),
}).strict();

const CellSchema = z.union([Text(LIMITS.maxCellTextLength), z.number().finite(), z.null()]);

const RecordSchema = z.object({
  id: Id,
  values: z.record(z.string(), CellSchema),
}).strict();

const DatasetSchema = z.object({
  id: Id,
  name: z.string().trim().min(1).max(LIMITS.maxNameLength),
  fields: z.array(FieldSchema).min(1).max(LIMITS.maxFieldsPerDataset),
  records: z.array(RecordSchema).max(LIMITS.maxRecordsPerDataset),
}).strict();

const ArtefactSchema = z.object({
  id: Id,
  type: z.enum(ARTEFACT_TYPE_IDS),
  datasetId: Id,
  mapping: z.object({
    category: Id,
    measure: Id,
    measure2: Id.optional(),
    measure3: Id.optional(),
    category2: Id.optional(),
  }).strict(),
  style: z.object({
    title: Text(LIMITS.maxNameLength),
    subtitle: Text(180).optional(),
    palette: z.enum(["indigo", "okabe-ito", "slate", "monochrome", "tol-bright", "pastel"]),
    legend: z.boolean(),
    showValues: z.boolean(),
    trendline: z.boolean().optional(),
    referenceValue: z.number().finite().optional(),
    axisMin: z.number().finite().optional(),
    axisMax: z.number().finite().optional(),
    showGridlines: z.boolean().optional(),
  }).strict(),
}).strict();

/** Structural validation of a whole project document, used before import and save. */
export const ProjectDocumentSchema = z
  .object({
    format: z.literal("northcharts.project"),
    formatVersion: z.literal(1),
    name: z.string().trim().min(1).max(LIMITS.maxNameLength),
    datasets: z.array(DatasetSchema).max(LIMITS.maxDatasetsPerProject),
    artefacts: z.array(ArtefactSchema).max(LIMITS.maxArtefactsPerProject),
  })
  .passthrough()
  .superRefine((document, context) => {
    const unique = (values: string[], path: (string | number)[], label: string) => {
      if (new Set(values).size !== values.length) {
        context.addIssue({ code: z.ZodIssueCode.custom, path, message: `${label} must be unique.` });
      }
    };

    unique(document.datasets.map((dataset) => dataset.id), ["datasets"], "Dataset IDs");
    unique(document.artefacts.map((artefact) => artefact.id), ["artefacts"], "Artefact IDs");

    for (const [datasetIndex, dataset] of document.datasets.entries()) {
      unique(dataset.fields.map((field) => field.id), ["datasets", datasetIndex, "fields"], "Field IDs");
      unique(dataset.records.map((record) => record.id), ["datasets", datasetIndex, "records"], "Record IDs");
      const fieldIds = new Set(dataset.fields.map((field) => field.id));
      for (const [recordIndex, record] of dataset.records.entries()) {
        for (const key of Object.keys(record.values)) {
          if (!fieldIds.has(key)) {
            context.addIssue({
              code: z.ZodIssueCode.custom,
              path: ["datasets", datasetIndex, "records", recordIndex, "values", key],
              message: "This value refers to a field that does not exist in the dataset.",
            });
          }
        }
      }
    }

    for (const [artefactIndex, artefact] of document.artefacts.entries()) {
      if (artefact.style.axisMin !== undefined && artefact.style.axisMax !== undefined && artefact.style.axisMin >= artefact.style.axisMax) {
        context.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["artefacts", artefactIndex, "style", "axisMax"],
          message: "Axis maximum must be greater than axis minimum.",
        });
      }
    }

    const datasetsById = new Map(document.datasets.map((dataset) => [dataset.id, dataset]));
    for (const [artefactIndex, artefact] of document.artefacts.entries()) {
      const dataset = datasetsById.get(artefact.datasetId);
      if (!dataset) {
        context.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["artefacts", artefactIndex, "datasetId"],
          message: "This artefact refers to a dataset that does not exist.",
        });
        continue;
      }
      const category = dataset.fields.find((field) => field.id === artefact.mapping.category);
      const measure = dataset.fields.find((field) => field.id === artefact.mapping.measure);
      if (!category || category.role !== "category") {
        context.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["artefacts", artefactIndex, "mapping", "category"],
          message: "Choose an existing category field.",
        });
      }
      if (!measure || measure.role !== "measure") {
        context.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["artefacts", artefactIndex, "mapping", "measure"],
          message: "Choose an existing measure field.",
        });
      }
      const extras: Array<["measure2" | "measure3" | "category2", "measure" | "category"]> = [
        ["measure2", "measure"], ["measure3", "measure"], ["category2", "category"],
      ];
      for (const [key, role] of extras) {
        const id = artefact.mapping[key];
        if (id === undefined) continue;
        const field = dataset.fields.find((candidate) => candidate.id === id);
        if (!field || field.role !== role) {
          context.addIssue({
            code: z.ZodIssueCode.custom,
            path: ["artefacts", artefactIndex, "mapping", key],
            message: `Choose an existing ${role} field.`,
          });
        }
      }
    }
  });

export type ParsedProjectDocument = z.infer<typeof ProjectDocumentSchema>;
