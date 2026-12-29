import type { Dataset, ArtefactTypeId } from "./types";

export interface ChartRecommendation {
  type: ArtefactTypeId;
  title: string;
  reason: string;
}

/** Transparent, deterministic chart suggestions derived only from the dataset's field roles and size. */
export function recommendCharts(dataset: Dataset): ChartRecommendation[] {
  const categories = dataset.fields.filter((field) => field.role === "category");
  const measures = dataset.fields.filter((field) => field.role === "measure");
  const recommendations: ChartRecommendation[] = [];
  if (categories.length && measures.length) {
    recommendations.push({ type: "bar-vertical", title: "Compare categories", reason: `Compare ${measures[0].name} across ${categories[0].name}.` });
    if (categories.length > 1) {
      recommendations.push({ type: "bar-grouped", title: "Compare groups", reason: `Split ${measures[0].name} by ${categories[1].name}.` });
      if (dataset.records.every((record) => typeof record.values[measures[0].id] === "number" && Number(record.values[measures[0].id]) >= 0)) {
        recommendations.push({ type: "bar-stacked", title: "Show composition", reason: `Show how ${categories[1].name} contributes to each ${categories[0].name} total.` });
      }
      if (categories[0].dataType === "date" || /month|date|year|time|week/i.test(categories[0].name)) {
        recommendations.push({ type: "line-multi", title: "Compare trends", reason: `Track ${measures[0].name} over ${categories[0].name} by ${categories[1].name}.` });
      }
    }
    if (dataset.records.length >= 3) recommendations.push({ type: "histogram", title: "Inspect distribution", reason: `See how ${measures[0].name} is distributed.` });
  }
  if (measures.length >= 2 && dataset.records.length >= 3) {
    recommendations.push({ type: "scatter", title: "Explore relationships", reason: `Check the relationship between ${measures[0].name} and ${measures[1].name}.` });
  }
  if (categories.length && measures.length && dataset.records.length >= 3) {
    recommendations.push({ type: "boxplot", title: "Compare spread", reason: `Compare the distribution of ${measures[0].name} within each ${categories[0].name}.` });
    recommendations.push({ type: "violin", title: "Explore distribution shape", reason: `Compare density and spread of ${measures[0].name} across groups.` });
  }
  return recommendations.slice(0, 5);
}
