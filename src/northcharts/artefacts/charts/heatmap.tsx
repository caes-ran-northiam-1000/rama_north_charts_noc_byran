import type { ReactElement } from "react";
import { readableOn, sequentialColour } from "../palettes";
import { formatSmart, truncate, type Size } from "../geometry";
import { mean } from "../stats";
import type { RenderInput } from "../types";
import { FONT, TEXT, TEXT_MUTED, accessibleChildren, title } from "./common";
import { axisLabel, emptyNote } from "./axes";

export interface Matrix {
  rows: string[];
  cols: string[];
  cells: Map<string, { value: number; n: number }>;
}

const KEY = (row: string, col: string) => `${row}\u0000${col}`;

/** Rows and columns keep first-appearance order. Repeated row/column pairs are averaged. */
export function buildMatrix(input: RenderInput): Matrix {
  const rows: string[] = [];
  const cols: string[] = [];
  const bucket = new Map<string, number[]>();
  for (const p of input.points) {
    if (p.group === undefined) continue;
    if (!rows.includes(p.label)) rows.push(p.label);
    if (!cols.includes(p.group)) cols.push(p.group);
    const k = KEY(p.label, p.group);
    const list = bucket.get(k);
    if (list) list.push(p.value);
    else bucket.set(k, [p.value]);
  }
  const cells = new Map<string, { value: number; n: number }>();
  for (const [k, values] of bucket) cells.set(k, { value: mean(values), n: values.length });
  return { rows, cols, cells };
}

export function describeHeatmap(input: RenderInput): string {
  const m = buildMatrix(input);
  const heading = input.style.title ? `Heatmap "${input.style.title}"` : "Heatmap";
  if (m.cells.size === 0) return `${heading} with no data.`;
  let hi: { r: string; c: string; v: number } | null = null;
  let lo: { r: string; c: string; v: number } | null = null;
  for (const r of m.rows) {
    for (const c of m.cols) {
      const cell = m.cells.get(KEY(r, c));
      if (!cell) continue;
      if (!hi || cell.value > hi.v) hi = { r, c, v: cell.value };
      if (!lo || cell.value < lo.v) lo = { r, c, v: cell.value };
    }
  }
  const name = input.axes?.measure?.name ?? "value";
  return `${heading} of ${m.rows.length} rows by ${m.cols.length} columns showing ${name}. Highest: ${hi!.r}, ${hi!.c} (${formatSmart(hi!.v, input.unit)}). Lowest: ${lo!.r}, ${lo!.c} (${formatSmart(lo!.v, input.unit)}).`;
}

export function renderHeatmap(input: RenderInput, size: Size): ReactElement {
  const { style, axes, unit } = input;
  const description = describeHeatmap(input);
  const m = buildMatrix(input);
  const elements: ReactElement[] = [];

  if (m.cells.size === 0) {
    elements.push(emptyNote(size, "Nothing to plot yet."));
  } else {
    const longest = Math.max(...m.rows.map((r) => r.length));
    const labelWidth = Math.min(170, Math.max(60, longest * 6.4 + 16));
    const rightPad = 24;
    const colWidth = (size.width - labelWidth - rightPad) / m.cols.length;
    const rotate = colWidth < 56;
    const headerHeight = rotate ? 76 : 34;
    const top = (style.title ? 44 : 12) + headerHeight;
    const legendHeight = 44;
    const box = {
      x: labelWidth,
      y: top,
      width: Math.max(1, size.width - labelWidth - rightPad),
      height: Math.max(1, size.height - top - legendHeight),
    };
    const cellW = box.width / m.cols.length;
    const cellH = box.height / m.rows.length;
    const values = [...m.cells.values()].map((c) => c.value);
    const lo = Math.min(...values);
    const hi = Math.max(...values);
    const tOf = (v: number) => (hi === lo ? 0.5 : (v - lo) / (hi - lo));

    m.cols.forEach((col, j) => {
      const cx = box.x + cellW * j + cellW / 2;
      const maxChars = rotate ? 14 : Math.max(3, Math.floor(cellW / 6.4));
      elements.push(
        <text
          key={`c-${j}`}
          x={cx}
          y={box.y - 8}
          textAnchor={rotate ? "start" : "middle"}
          transform={rotate ? `rotate(-40 ${cx} ${box.y - 8})` : undefined}
          fontFamily={FONT}
          fontSize={11}
          fill={TEXT_MUTED}
        >
          {truncate(col, maxChars)}
        </text>,
      );
    });
    m.rows.forEach((row, i) => {
      const cy = box.y + cellH * i + cellH / 2;
      if (cellH >= 11) {
        elements.push(
          <text key={`r-${i}`} x={box.x - 8} y={cy} textAnchor="end" dominantBaseline="middle" fontFamily={FONT} fontSize={11} fill={TEXT_MUTED}>
            {truncate(row, Math.floor((labelWidth - 12) / 6.2))}
          </text>,
        );
      }
      m.cols.forEach((col, j) => {
        const cell = m.cells.get(KEY(row, col));
        const x = box.x + cellW * j;
        const y = box.y + cellH * i;
        if (!cell) {
          elements.push(
            <rect key={`x-${i}-${j}`} x={x} y={y} width={cellW} height={cellH} fill="#f1f3f5" stroke="#ffffff" strokeWidth={1}>
              <title>{`${row}, ${col}: no data`}</title>
            </rect>,
          );
          return;
        }
        const fill = sequentialColour(style.palette, tOf(cell.value));
        const note = cell.n > 1 ? ` (mean of ${cell.n})` : "";
        elements.push(
          <g key={`x-${i}-${j}`}>
            <rect x={x} y={y} width={cellW} height={cellH} fill={fill} stroke="#ffffff" strokeWidth={1}>
              <title>{`${row}, ${col}: ${formatSmart(cell.value, unit)}${note}`}</title>
            </rect>
            {style.showValues && cellW >= 34 && cellH >= 14 ? (
              <text x={x + cellW / 2} y={y + cellH / 2} textAnchor="middle" dominantBaseline="middle" fontFamily={FONT} fontSize={11} fill={readableOn(fill)}>
                {formatSmart(cell.value)}
              </text>
            ) : null}
          </g>,
        );
      });
    });

    // Legend: a 24-step ramp with the lowest and highest cell values.
    const barWidth = Math.min(220, box.width);
    const barX = box.x + box.width - barWidth;
    const barY = box.y + box.height + 16;
    const steps = 24;
    for (let s = 0; s < steps; s += 1) {
      elements.push(<rect key={`lg-${s}`} x={barX + (barWidth / steps) * s} y={barY} width={barWidth / steps + 0.5} height={10} fill={sequentialColour(style.palette, s / (steps - 1))} />);
    }
    elements.push(
      <text key="lg-lo" x={barX} y={barY + 24} fontFamily={FONT} fontSize={10} fill={TEXT_MUTED}>{formatSmart(lo, unit)}</text>,
      <text key="lg-hi" x={barX + barWidth} y={barY + 24} textAnchor="end" fontFamily={FONT} fontSize={10} fill={TEXT_MUTED}>{formatSmart(hi, unit)}</text>,
      <text key="lg-name" x={box.x} y={barY + 9} fontFamily={FONT} fontSize={11} fill={TEXT}>{axisLabel(axes?.measure, "Value")}</text>,
    );
  }

  return (
    <svg xmlns="http://www.w3.org/2000/svg" width={size.width} height={size.height} viewBox={`0 0 ${size.width} ${size.height}`} role="img" aria-label={description} data-artefact="heatmap">
      {accessibleChildren(style.title, description)}
      {title(style.title, size.width, style.subtitle)}
      {elements}
    </svg>
  );
}
