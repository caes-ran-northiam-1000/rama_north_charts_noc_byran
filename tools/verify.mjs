import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { build } from "esbuild";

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
    },
    bundle: true,
    format: "esm",
    platform: "node",
    outdir: temporary,
    outExtension: { ".js": ".mjs" },
    loader: { ".json": "json" },
    logLevel: "silent",
  });

  const load = async (name) => import(pathToFileURL(join(temporary, name + ".mjs")).href);
  const [{ buildDatasetFromText, buildDatasetFromJson, parseNumber }, { parseDelimited }, { profileDataset, datasetQuality }, { analyseDataset }, { recommendCharts }, { addCalculatedColumn, sortDataset }] =
    await Promise.all(["buildDataset", "parseDelimited", "profile", "insights", "recommendations", "transform"].map(load));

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
  const nestedImport = buildDatasetFromJson('[{"Region":"East","Info":{"value":12}}]', "Nested JSON");
  assert.ok(nestedImport.errors.length > 0);

  console.log("NorthCharts verification passed: parser, currency values, data import, profiling, insights, recommendations and transformations.");
} finally {
  await rm(temporary, { recursive: true, force: true });
}
