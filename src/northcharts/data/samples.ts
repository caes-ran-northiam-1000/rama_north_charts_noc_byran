import type { Dataset, ProjectDocument } from "./types";
import { PROJECT_FORMAT, PROJECT_FORMAT_VERSION } from "./types";
import type { ArtefactMapping, ArtefactStyle, ArtefactTypeId } from "./types";
import type { ExtraSlot } from "./validation";

/** Starter content for a new project, so the first screen always shows a chart. */
export function sampleDocument(name: string): ProjectDocument {
  return {
    format: PROJECT_FORMAT,
    formatVersion: PROJECT_FORMAT_VERSION,
    name,
    datasets: [
      {
        id: "ds_revenue",
        name: "Revenue by product",
        fields: [
          { id: "f_product", name: "Product", role: "category" },
          { id: "f_revenue", name: "Revenue", role: "measure", unit: "%" },
        ],
        records: [
          { id: "r_1", values: { f_product: "Product A", f_revenue: 45 } },
          { id: "r_2", values: { f_product: "Product B", f_revenue: 30 } },
          { id: "r_3", values: { f_product: "Product C", f_revenue: 25 } },
        ],
      },
    ],
    artefacts: [
      {
        id: "art_pie",
        type: "pie",
        datasetId: "ds_revenue",
        mapping: { category: "f_product", measure: "f_revenue" },
        style: { title: "Q3 revenue split", palette: "indigo", legend: true, showValues: true },
      },
    ],
  };
}

export function newId(prefix: string): string {
  return `${prefix}_${crypto.randomUUID().replace(/-/g, "").slice(0, 12)}`;
}

export type TemplateId =
  | "revenue" | "monthly" | "regional" | "executive" | "funnel" | "profit"
  | "dose" | "groups" | "effects" | "targets" | "matrix";

/** Ready-to-edit starter projects. Every template uses the same portable project format. */
export function templateDocument(name: string, template: TemplateId): ProjectDocument {
  const base = sampleDocument(name);
  const makeDataset = (
    datasetName: string,
    categoryName: string,
    measureName: string,
    unit: string | undefined,
    rows: Array<[string, number]>,
  ) => {
    const categoryId = newId("f");
    const measureId = newId("f");
    const datasetId = newId("ds");
    return {
      dataset: {
        id: datasetId,
        name: datasetName,
        fields: [
          { id: categoryId, name: categoryName, role: "category" as const },
          { id: measureId, name: measureName, role: "measure" as const, ...(unit ? { unit } : {}) },
        ],
        records: rows.map(([label, value]) => ({
          id: newId("r"),
          values: { [categoryId]: label, [measureId]: value },
        })),
      },
      mapping: { category: categoryId, measure: measureId },
    };
  };

  const create = (datasetName: string, categoryName: string, measureName: string, unit: string | undefined,
    rows: Array<[string, number]>, type: ProjectDocument["artefacts"][number]["type"], chartTitle: string,
    palette: ProjectDocument["artefacts"][number]["style"]["palette"] = "indigo"): ProjectDocument => {
    const built = makeDataset(datasetName, categoryName, measureName, unit, rows);
    return {
      ...base,
      datasets: [built.dataset],
      artefacts: [{
        id: newId("art"),
        type,
        datasetId: built.dataset.id,
        mapping: built.mapping,
        style: { title: chartTitle, palette, legend: type === "pie" || type === "donut", showValues: true },
      }],
    };
  };


  /** Template with several columns, for charts that need more than one number. */
  const createCustom = (spec: {
    datasetName: string;
    fields: Array<{ name: string; role: "category" | "measure"; unit?: string }>;
    rows: Array<Array<string | number>>;
    type: ArtefactTypeId;
    chartTitle: string;
    mapping: (fieldIds: string[]) => ArtefactMapping;
    palette?: ArtefactStyle["palette"];
    style?: Partial<ArtefactStyle>;
  }): ProjectDocument => {
    const datasetId = newId("ds");
    const fieldIds = spec.fields.map(() => newId("f"));
    return {
      ...base,
      datasets: [{
        id: datasetId,
        name: spec.datasetName,
        fields: spec.fields.map((field, i) => ({
          id: fieldIds[i], name: field.name, role: field.role, ...(field.unit ? { unit: field.unit } : {}),
        })),
        records: spec.rows.map((row) => ({
          id: newId("r"),
          values: Object.fromEntries(fieldIds.map((id, i) => [id, row[i] ?? null])),
        })),
      }],
      artefacts: [{
        id: newId("art"),
        type: spec.type,
        datasetId,
        mapping: spec.mapping(fieldIds),
        style: { title: spec.chartTitle, palette: spec.palette ?? "okabe-ito", legend: false, showValues: true, ...spec.style },
      }],
    };
  };

  switch (template) {
    case "revenue":
      return base;
    case "monthly":
      return create("Monthly performance", "Month", "Revenue", "$", [
        ["Jan", 42], ["Feb", 48], ["Mar", 45], ["Apr", 57], ["May", 63], ["Jun", 71],
        ["Jul", 68], ["Aug", 79], ["Sep", 86], ["Oct", 82], ["Nov", 94], ["Dec", 108],
      ], "line", "Monthly revenue trend");
    case "regional":
      return create("Regional performance", "Region", "Sales", "M", [
        ["North America", 86], ["Europe", 72], ["Asia Pacific", 64], ["Latin America", 38], ["Middle East", 26],
      ], "bar-horizontal", "Sales by region", "slate");
    case "executive":
      return create("Executive indicators", "Indicator", "Value", undefined, [
        ["Revenue", 128], ["Operating profit", 34], ["New customers", 860], ["Retention", 92],
      ], "kpi", "Executive snapshot", "okabe-ito");
    case "funnel":
      return create("Conversion journey", "Stage", "People", undefined, [
        ["Website visits", 12000], ["Product sign-ups", 5400], ["Activated users", 2800], ["Qualified leads", 1350], ["Customers", 620],
      ], "funnel", "Customer conversion funnel", "okabe-ito");
    case "profit":
      return create("Profit bridge", "Driver", "Change", "$M", [
        ["Opening profit", 120], ["New business", 34], ["Expansion", 18], ["Operating costs", -22], ["Marketing", -12], ["Efficiency", 16],
      ], "waterfall", "Profit movement", "slate");
    case "dose":
      return createCustom({
        datasetName: "Dose response (sample data)",
        fields: [
          { name: "Sample", role: "category" },
          { name: "Dose", role: "measure", unit: "mg/kg" },
          { name: "Response", role: "measure", unit: "%" },
        ],
        rows: [
          ["S1", 0.5, 4.1], ["S2", 1, 7.9], ["S3", 1.5, 10.2], ["S4", 2, 13.8], ["S5", 3, 19.5], ["S6", 4, 22.1],
          ["S7", 5, 29.6], ["S8", 6, 31], ["S9", 8, 41.2], ["S10", 10, 48.7], ["S11", 12, 55.1], ["S12", 14, 60.3],
        ],
        type: "scatter",
        chartTitle: "Response rises with dose (sample data)",
        mapping: ([c, x, y]) => ({ category: c, measure: x, measure2: y }),
        style: { showValues: false, trendline: true },
      });
    case "groups": {
      const groups: Array<[string, number[]]> = [
        ["Control", [10.2, 11.5, 9.8, 10.9, 12.1, 10.4, 11, 10.7]],
        ["Low dose", [13.1, 14.2, 12.8, 15, 13.9, 14.6, 13.3, 20.5]],
        ["High dose", [18.4, 19.9, 17.6, 21.2, 20.3, 19.1, 18.8, 20.7]],
      ];
      return createCustom({
        datasetName: "Assay replicates (sample data)",
        fields: [
          { name: "Treatment", role: "category" },
          { name: "Signal", role: "measure", unit: "AU" },
        ],
        rows: groups.flatMap(([name, values]) => values.map((v): Array<string | number> => [name, v])),
        type: "boxplot",
        chartTitle: "Signal by treatment group (sample data)",
        mapping: ([c, m]) => ({ category: c, measure: m }),
      });
    }
    case "effects":
      return createCustom({
        datasetName: "Study effects (sample data)",
        fields: [
          { name: "Study", role: "category" },
          { name: "Effect size", role: "measure" },
          { name: "95% CI half-width", role: "measure" },
        ],
        rows: [
          ["Study A", 0.42, 0.21], ["Study B", 0.15, 0.3], ["Study C", 0.58, 0.18], ["Study D", -0.05, 0.25],
          ["Study E", 0.33, 0.15], ["Study F", 0.71, 0.4], ["Pooled", 0.36, 0.09],
        ],
        type: "forest",
        chartTitle: "Effect sizes with 95% intervals (sample data)",
        mapping: ([c, e, w]) => ({ category: c, measure: e, measure2: w }),
        style: { referenceValue: 0 },
      });
    case "targets":
      return createCustom({
        datasetName: "Project milestones (sample data)",
        fields: [
          { name: "Milestone", role: "category" },
          { name: "Actual", role: "measure" },
          { name: "Target", role: "measure" },
        ],
        rows: [["Samples processed", 840, 1000], ["Sequencing runs", 46, 40], ["Protocols validated", 9, 12], ["Papers drafted", 3, 4]],
        type: "bullet",
        chartTitle: "Progress against target (sample data)",
        mapping: ([c, a, t]) => ({ category: c, measure: a, measure2: t }),
        palette: "slate",
      });
    case "matrix": {
      const conditions = ["Baseline", "Heat", "Cold", "Drug"];
      const samples: Array<[string, number[]]> = [
        ["Sample 1", [5.2, 8.9, 3.1, 6.4]], ["Sample 2", [4.8, 9.4, 2.7, 7.1]], ["Sample 3", [6.1, 7.8, 3.9, 5.2]],
        ["Sample 4", [5.5, 10.2, 2.2, 8.3]], ["Sample 5", [4.9, 8.1, 3.4, 6.0]],
      ];
      return createCustom({
        datasetName: "Expression by condition (sample data)",
        fields: [
          { name: "Sample", role: "category" },
          { name: "Condition", role: "category" },
          { name: "Expression", role: "measure", unit: "AU" },
        ],
        rows: samples.flatMap(([name, values]) => values.map((v, i): Array<string | number> => [name, conditions[i], v])),
        type: "heatmap",
        chartTitle: "Expression across conditions (sample data)",
        mapping: ([c, g, m]) => ({ category: c, measure: m, category2: g }),
        palette: "indigo",
      });
    }
  }

}

const defaultTemplateByArtefact: Record<ArtefactTypeId, TemplateId> = {
  pie: "revenue",
  donut: "revenue",
  "bar-vertical": "regional",
  "bar-horizontal": "regional",
  lollipop: "regional",
  line: "monthly",
  area: "monthly",
  kpi: "executive",
  table: "revenue",
  radar: "regional",
  funnel: "funnel",
  waterfall: "profit",
  treemap: "regional",
  histogram: "groups",
  scatter: "dose",
  bubble: "dose",
  heatmap: "matrix",
  bullet: "targets",
  boxplot: "groups",
  "bar-error": "effects",
  forest: "effects",
  dumbbell: "targets",
  pareto: "regional",
  "bar-grouped": "regional",
  "bar-stacked": "regional",
  "line-multi": "monthly",
  violin: "groups",
  ecdf: "groups",
};

/** Creates an independent, chart-ready sample dataset with fresh record and field IDs. */
export function defaultDatasetForArtefact(
  type: ArtefactTypeId,
  chartName: string,
  slots: readonly ExtraSlot[] = [],
): Dataset {
  const source = templateDocument(chartName, defaultTemplateByArtefact[type]).datasets[0];
  const fields: Dataset["fields"] = source.fields.map((field) => ({ ...field, id: newId("f") }));
  let records: Dataset["records"] = source.records.map((record) => ({
    id: newId("r"),
    values: Object.fromEntries(source.fields.map((field, index) => [fields[index].id, record.values[field.id] ?? null])),
  }));
  const usedCategories = new Set([fields.find((field) => field.role === "category")?.id].filter((id): id is string => Boolean(id)));
  const usedMeasures = new Set([fields.find((field) => field.role === "measure")?.id].filter((id): id is string => Boolean(id)));

  for (const slot of slots) {
    const role = slot.key === "category2" ? "category" : "measure";
    const used = role === "category" ? usedCategories : usedMeasures;
    if (fields.some((field) => field.role === role && !used.has(field.id))) {
      const next = fields.find((field) => field.role === role && !used.has(field.id));
      if (next) used.add(next.id);
      continue;
    }

    const fieldId = newId("f");
    fields.push({
      id: fieldId,
      name: slot.label,
      role,
      dataType: role === "category" ? "text" : "number",
    });

    if (role === "category") {
      const measureFields = fields.filter((field) => field.role === "measure");
      records = records.flatMap((record) => {
        const secondValues = { ...record.values, [fieldId]: "Series B" };
        for (const measureField of measureFields) {
          const value = record.values[measureField.id];
          if (typeof value === "number") secondValues[measureField.id] = value * 1.15;
        }
        return [
          { id: newId("r"), values: { ...record.values, [fieldId]: "Series A" } },
          { id: newId("r"), values: secondValues },
        ];
      });
      used.add(fieldId);
      continue;
    }

    const baseMeasure = fields.find((field) => field.role === "measure" && field.id !== fieldId);
    records = records.map((record, index) => {
      const baseValue = baseMeasure ? record.values[baseMeasure.id] : null;
      const numericBase = typeof baseValue === "number" && Number.isFinite(baseValue) ? baseValue : index + 1;
      const value = slot.key === "measure3"
        ? 10 + index * 5
        : Math.max(0.1, Math.abs(numericBase) * (type === "bullet" ? 1.15 : 0.12));
      return { ...record, values: { ...record.values, [fieldId]: value } };
    });
    used.add(fieldId);
  }

  return {
    id: newId("ds"),
    name: `${chartName} sample data`,
    fields,
    records,
  };
}
