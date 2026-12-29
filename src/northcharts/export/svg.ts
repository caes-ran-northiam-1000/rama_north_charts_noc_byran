/** Serialises a rendered artefact to a standalone SVG document. */
export function serialiseSvg(element: SVGSVGElement): string {
  const clone = element.cloneNode(true) as SVGSVGElement;
  clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  clone.removeAttribute("role");
  clone.removeAttribute("aria-label");
  clone.removeAttribute("data-artefact");
  const body = new XMLSerializer().serializeToString(clone);
  return `<?xml version="1.0" encoding="UTF-8"?>\n${body}\n`;
}

/** Filename safe for every common operating system. */
export function safeFilename(name: string, extension: string): string {
  const base = name
    .normalize("NFKD")
    .replace(/[^\w\s-]/g, "")
    .trim()
    .replace(/\s+/g, "-")
    .toLowerCase()
    .slice(0, 80);
  return `${base || "northcharts"}.${extension}`;
}

export function downloadText(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: `${mimeType};charset=utf-8` });
  downloadBlob(filename, blob);
}

export function downloadBlob(filename: string, blob: Blob): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}


/**
 * Compose multiple rendered SVG charts into one publication-ready board.
 * Nested SVG viewports preserve each chart's original geometry and accessible
 * title/description; no renderer needs a separate export implementation.
 */
export function composeSvgBoard(elements: readonly SVGSVGElement[], heading: string): SVGSVGElement {
  if (elements.length === 0) throw new Error("There are no charts on this board to export.");
  const namespace = "http://www.w3.org/2000/svg";
  const columns = elements.length === 1 ? 1 : 2;
  const cellWidth = 640;
  const cellHeight = 420;
  const gap = 28;
  const margin = 36;
  const headingHeight = heading.trim() ? 76 : 24;
  const rows = Math.ceil(elements.length / columns);
  const width = margin * 2 + columns * cellWidth + (columns - 1) * gap;
  const height = margin + headingHeight + rows * cellHeight + (rows - 1) * gap + margin;

  const root = document.createElementNS(namespace, "svg");
  root.setAttribute("xmlns", namespace);
  root.setAttribute("width", String(width));
  root.setAttribute("height", String(height));
  root.setAttribute("viewBox", "0 0 " + width + " " + height);
  root.setAttribute("role", "img");
  root.setAttribute("aria-label", heading + " chart board");

  const title = document.createElementNS(namespace, "title");
  title.textContent = heading + " — chart board";
  root.appendChild(title);
  const description = document.createElementNS(namespace, "desc");
  description.textContent = elements.length + " charts arranged in a " + columns + "-column board.";
  root.appendChild(description);

  const background = document.createElementNS(namespace, "rect");
  background.setAttribute("width", "100%");
  background.setAttribute("height", "100%");
  background.setAttribute("fill", "#f5f8fd");
  root.appendChild(background);

  if (heading.trim()) {
    const label = document.createElementNS(namespace, "text");
    label.setAttribute("x", String(margin));
    label.setAttribute("y", String(margin + 27));
    label.setAttribute("font-family", 'system-ui, -apple-system, "Segoe UI", Arial, sans-serif');
    label.setAttribute("font-size", "22");
    label.setAttribute("font-weight", "700");
    label.setAttribute("fill", "#152744");
    label.textContent = heading;
    root.appendChild(label);
    const meta = document.createElementNS(namespace, "text");
    meta.setAttribute("x", String(margin));
    meta.setAttribute("y", String(margin + 49));
    meta.setAttribute("font-family", 'system-ui, -apple-system, "Segoe UI", Arial, sans-serif');
    meta.setAttribute("font-size", "11");
    meta.setAttribute("fill", "#64758d");
    meta.textContent = elements.length + " visualisations";
    root.appendChild(meta);
  }

  elements.forEach((element, index) => {
    const column = index % columns;
    const row = Math.floor(index / columns);
    const x = margin + column * (cellWidth + gap);
    const y = margin + headingHeight + row * (cellHeight + gap);
    const frame = document.createElementNS(namespace, "rect");
    frame.setAttribute("x", String(x));
    frame.setAttribute("y", String(y));
    frame.setAttribute("width", String(cellWidth));
    frame.setAttribute("height", String(cellHeight));
    frame.setAttribute("rx", "10");
    frame.setAttribute("fill", "#ffffff");
    frame.setAttribute("stroke", "#dce7f4");
    root.appendChild(frame);

    const nested = document.createElementNS(namespace, "svg");
    nested.setAttribute("x", String(x));
    nested.setAttribute("y", String(y));
    nested.setAttribute("width", String(cellWidth));
    nested.setAttribute("height", String(cellHeight));
    nested.setAttribute("viewBox", element.getAttribute("viewBox") ?? "0 0 640 420");
    nested.setAttribute("preserveAspectRatio", "xMidYMid meet");
    element.childNodes.forEach((node) => nested.appendChild(node.cloneNode(true)));
    root.appendChild(nested);
  });
  return root;
}
