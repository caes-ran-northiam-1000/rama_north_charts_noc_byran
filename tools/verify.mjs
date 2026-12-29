import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { build } from "esbuild";
import { renderToStaticMarkup } from "react-dom/server";

const root = resolve(new URL("..", import.meta.url).pathname);
const temporary = await mkdtemp(join(tmpdir(), "northcharts-verify-"));

try {
  await build({
    entryPoints: {
      buildDataset: join(root, "src/northcharts/data/import/buildDataset.ts"),
      parseDelimited: join(root, "src/northcharts/data/import/parseDelimited.ts"),
      profile: join(root, "src/northcharts/data/profile.ts"),
      insights: join(root, "src/northcharts/data/insights.ts"),
      recommendations: join(root, "src/northcharts/data/recommendations.ts"),
      transform: join(root, "src/northcharts/data/transform.ts"),
      query: join(root, "src/northcharts/data/queryEngine.ts"),
      chartRegistry: join(root, "src/northcharts/artefacts/registry.ts"),
      sampleData: join(root, "src/northcharts/data/samples.ts"),
      mapping: join(root, "src/northcharts/artefacts/mapping.ts"),
      chartInput: join(root, "src/northcharts/artefacts/input.ts"),
      validation: join(root, "src/northcharts/data/validation.ts"),
    },
    bundle: true,
    format: "esm",
    platform: "node",
    outdir: temporary,
    outExtension: { ".js": ".mjs" },
    loader: { ".json": "json" },
    alias: { "@": join(root, "src/northcharts") },
    jsx: "automatic",
    logLevel: "silent",
  });

  const load = async (name) => import(pathToFileURL(join(temporary, name + ".mjs")).href);
  const [{ buildDatasetFromText, buildDatasetFromJson, buildDatasetFromJsonLines, parseNumber }, { parseDelimited }, { profileDataset, datasetQuality }, { analyseDataset }, { recommendCharts }, { addCalculatedColumn, sortDataset }, { ARTEFACTS }, { defaultDatasetForArtefact }, { defaultMapping }, { buildRenderInput, validationOptionsFor }, { validateArtefact, hasErrors }, { filterDataset, aggregateDataset, pivotDataset, joinDatasets }] =
    await Promise.all(["buildDataset", "parseDelimited", "profile", "insights", "recommendations", "transform", "chartRegistry", "sampleData", "mapping", "chartInput", "validation", "query"].map(load));

  // Delimited parsing: quoted delimiters, doubled quotes, embedded newlines, BOM and line endings.
  assert.deepEqual(parseDelimited('Name,Value\r\n"North, East",10'), [["Name", "Value"], ["North, East", "10"]]);
  assert.deepEqual(parseDelimited('Name,Value\n"He said ""go""",2'), [["Name", "Value"], ['He said "go"', "2"]]);
  assert.deepEqual(parseDelimited('Name,Value\n"Line one\nLine two",3'), [["Name", "Value"], ["Line one\nLine two", "3"]]);
  assert.deepEqual(parseDelimited('\uFEFFName\tValue\r\nA\t1'), [["Name", "Value"], ["A", "1"]]);
  assert.throws(() => parseDelimited('Name,Value\n"unfinished,3'), /unclosed quoted field/i);
  assert.throws(() => parseDelimited('Name,Value\nbad"quote,3'), /quote appeared inside/i);
  assert.throws(() => parseDelimited('Name,Value\n"closed"x,3'), /unexpected text after/i);

  // Locale-aware number import and common accounting presentation.
  assert.equal(parseNumber("$1,234.50"), 1234.5);
  assert.equal(parseNumber("(€1.234,50)"), -1234.5);
  assert.equal(parseNumber("−£250.00"), -250);
  assert.equal(parseNumber("EUR 2.500,25"), 2500.25);
  assert.equal(parseNumber("42.5%"), 42.5);
  assert.equal(parseNumber("12 kg"), null);
  assert.equal(parseNumber("not numeric"), null);

  const source = [
    "Region,Revenue,Cost",
    "A,10,20",
    "B,20,40",
    "C,30,60",
    "D,40,80",
    "E,50,100",
    "F,60,120",
    "G,70,140",
    "G,70,140",
    ",65,130",
  ].join("\n");
  const imported = buildDatasetFromText(source, "Verification dataset");
  assert.equal(imported.errors.length, 0);
  assert.ok(imported.dataset);
  const dataset = imported.dataset;
  assert.equal(dataset.records.length, 9);
  assert.equal(dataset.fields.filter((field) => field.role === "measure").length, 2);

  const quality = datasetQuality(dataset);
  assert.equal(quality.duplicateRows, 1);
  assert.equal(quality.missingCells, 1);
  assert.equal(profileDataset(dataset).length, 3);

  const findings = analyseDataset(dataset);
  assert.ok(findings.some((finding) => finding.id === "duplicate-rows"));
  assert.ok(findings.some((finding) => finding.id === "missing:" + dataset.fields[0].id));
  assert.ok(findings.some((finding) => finding.id.startsWith("correlation:")));

  const recommendations = recommendCharts(dataset);
  assert.ok(recommendations.some((item) => item.type === "scatter"));

  const revenue = dataset.fields.find((field) => field.name === "Revenue");
  const cost = dataset.fields.find((field) => field.name === "Cost");
  assert.ok(revenue && cost);
  const withMargin = addCalculatedColumn(dataset, "Gross margin", "[Revenue] - [Cost]");
  const margin = withMargin.fields.find((field) => field.name === "Gross margin");
  assert.ok(margin);
  assert.equal(withMargin.records[0].values[margin.id], -10);

  const withBlank = {
    ...dataset,
    records: dataset.records.map((record, index) =>
      index === 0 ? { ...record, values: { ...record.values, [revenue.id]: null } } : record
    ),
  };
  const sorted = sortDataset(withBlank, revenue.id, "desc");
  assert.equal(sorted.records[sorted.records.length - 1].values[revenue.id], null);

  const jsonImport = buildDatasetFromJson('[{"Region":"East","Sales":12},{"Region":"West","Sales":15}]', "JSON import");
  assert.equal(jsonImport.errors.length, 0);
  assert.equal(jsonImport.dataset?.records.length, 2);
  const nestedImport = buildDatasetFromJson('[{"Region":"East","Sales":12,"Info":{"value":12}}]', "Nested JSON");
  assert.equal(nestedImport.errors.length, 0);
  assert.ok(nestedImport.dataset?.fields.some((field) => field.name === "Info.value"));
  const jsonLines = buildDatasetFromJsonLines('{"Region":"East","Sales":12}\n{"Region":"West","Sales":15}', "JSON Lines");
  assert.equal(jsonLines.errors.length, 0);
  assert.equal(jsonLines.dataset?.records.length, 2);

  // Query Lab: filtering, grouped summaries, pivots and joins are deterministic and preserve sources.
  const filtered = filterDataset(dataset, [{ fieldId: revenue.id, operator: "greater-than", value: "40" }]);
  assert.equal(filtered.records.length, 5);
  const invalidNumericFilter = filterDataset(dataset, [{ fieldId: revenue.id, operator: "not-equals", value: "not a number" }]);
  assert.equal(invalidNumericFilter.records.length, 0);
  const summary = aggregateDataset(dataset, dataset.fields[0].id, revenue.id, "sum");
  const summaryMeasure = summary.fields.find((field) => field.role === "measure");
  const summaryGroup = summary.fields.find((field) => field.role === "category");
  assert.ok(summaryMeasure && summaryGroup);
  const gSummary = summary.records.find((record) => record.values[summaryGroup.id] === "G");
  assert.equal(gSummary?.values[summaryMeasure.id], 140);
  assert.equal(dataset.records.length, 9, "Aggregation must not mutate the source dataset.");

  const expanded = {
    ...dataset,
    fields: [...dataset.fields, { id: "channel", name: "Channel", role: "category", dataType: "text" }],
    records: dataset.records.map((record, index) => ({ ...record, values: { ...record.values, channel: index % 2 ? "Web" : "Retail" } })),
  };
  const pivot = pivotDataset(expanded, dataset.fields[0].id, "channel", revenue.id, "sum");
  assert.equal(pivot.fields.length, 3);
  assert.equal(pivot.records.length >= 7, true);

  const lookup = {
    id: "lookup-dataset",
    name: "Targets",
    fields: [
      { id: "lookup-region", name: "Region", role: "category", dataType: "text" },
      { id: "lookup-budget", name: "Budget", role: "measure", dataType: "number" },
    ],
    records: ["A", "B", "C", "D", "E", "F", "G"].map((region, index) => ({
      id: "lookup-row-" + index,
      values: { "lookup-region": region, "lookup-budget": (index + 1) * 100 },
    })),
  };
  const joined = joinDatasets(dataset, lookup, dataset.fields[0].id, "lookup-region", "left");
  assert.equal(joined.records.length, 9);
  assert.equal(joined.fields.length, 4);
  assert.ok(joined.fields.some((field) => field.name.includes("Budget")));
  const innerJoined = joinDatasets(dataset, lookup, dataset.fields[0].id, "lookup-region", "inner");
  assert.equal(innerJoined.records.length, 8);

  // Exercise every chart family through the same registry → validation → input → SVG path as the editor.
  const renderedTypes = [];
  for (const definition of ARTEFACTS) {
    const sample = defaultDatasetForArtefact(definition.id, definition.label, definition.slots ?? []);
    const fieldMapping = defaultMapping(sample, definition.slots ?? []);
    assert.ok(fieldMapping, `No default field mapping for ${definition.id}`);
    const artefact = {
      id: "verification-artefact",
      type: definition.id,
      datasetId: sample.id,
      mapping: fieldMapping,
      style: { title: definition.label, subtitle: "Verification subtitle", palette: "tol-bright", legend: true, showValues: true, trendline: true, referenceValue: 0 },
    };
    const issues = validateArtefact(sample, artefact, validationOptionsFor(definition));
    assert.equal(hasErrors(issues), false, `${definition.id} sample failed validation: ${issues.map((issue) => issue.message).join("; ")}`);
    const input = buildRenderInput(sample, artefact, definition);
    const element = definition.render(input, { width: 640, height: 420 });
    const firstRender = renderToStaticMarkup(element);
    const secondRender = renderToStaticMarkup(definition.render(input, { width: 640, height: 420 }));
    assert.match(firstRender, /<svg\b/, `${definition.id} did not render an SVG`);
    assert.match(firstRender, /<title>/, `${definition.id} is missing an accessible SVG title`);
    assert.match(firstRender, /Verification subtitle/, `${definition.id} did not render its editorial subtitle`);
    assert.doesNotMatch(firstRender, /\b(?:NaN|Infinity|undefined)\b/, `${definition.id} emitted an invalid numeric or text value`);
    assert.equal(firstRender, secondRender, `${definition.id} rendering is not deterministic`);
    renderedTypes.push(definition.id);
  }

  console.log(`NorthCharts verification passed: data pipeline plus ${renderedTypes.length} deterministic, accessible chart renderers (${renderedTypes.join(", ")}).`);
} finally {
  await rm(temporary, { recursive: true, force: true });
}
