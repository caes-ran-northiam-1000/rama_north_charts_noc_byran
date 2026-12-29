import { jsPDF } from "jspdf";
import { svg2pdf } from "svg2pdf.js";

/**
 * Renders an artefact's SVG into a one-page PDF. Shapes and text stay vector,
 * so the file scales cleanly and text remains selectable.
 */
export async function svgToPdfBlob(svgElement: SVGSVGElement, width: number, height: number): Promise<Blob> {
  const pdf = new jsPDF({
    orientation: width >= height ? "landscape" : "portrait",
    unit: "pt",
    format: [width, height],
    compress: true,
  });
  pdf.setProperties({ title: svgElement.querySelector("title")?.textContent ?? "NorthCharts chart", creator: "NorthChartsApp" });
  await svg2pdf(svgElement, pdf, { x: 0, y: 0, width, height });
  return pdf.output("blob");
}
