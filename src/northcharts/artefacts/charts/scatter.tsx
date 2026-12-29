import type { ReactElement } from "react";
import { seriesColour } from "../palettes";
import { formatSmart, niceRange, type Size } from "../geometry";
import { linearRegression, type Regression } from "../stats";
import type { RenderInput } from "../types";
import { FONT, TEXT, TEXT_MUTED, accessibleChildren, title } from "./common";
import { axisLabel, axisTitles, emptyNote, frame, linear, xGrid, yGrid } from "./axes";

interface XY {
  label: string;
  x: number;
  y: number;
}

function toXY(input: RenderInput): XY[] {
  return input.points
    .filter((p) => p.value2 !== undefined && Number.isFinite(p.value2))
    .map((p) => ({ label: p.label, x: p.value, y: p.value2 as number }));
}

function fit(points: XY[], wanted: boolean): Regression | null {
  if (!wanted || points.length < 3) return null;
  return linearRegression(points.map((p) => p.x), points.map((p) => p.y));
}

export function describeScatter(input: RenderInput): string {
  const pts = toXY(input);
  const heading = input.style.title ? `Scatter plot "${input.style.title}"` : "Scatter plot";
  if (pts.length === 0) return `${heading} with no data.`;
  const xName = input.axes?.measure?.name ?? "x";
  const yName = input.axes?.measure2?.name ?? "y";
  const reg = fit(pts, true);
  const trend = reg ? ` Correlation r = ${reg.r.toFixed(2)}, R² = ${reg.r2.toFixed(2)}.` : "";
  return `${heading} of ${pts.length} points, ${yName} against ${xName}.${trend}`;
}

/** Clips a fitted line to the visible y range so it never leaves the plot. */
function clippedLine(reg: Regression, x0: number, x1: number, y0: number, y1: number): [number, number, number, number] | null {
  let a = x0;
  let b = x1;
  if (reg.slope !== 0) {
    const xAtLow = (y0 - reg.intercept) / reg.slope;
    const xAtHigh = (y1 - reg.intercept) / reg.slope;
    a = Math.max(a, Math.min(xAtLow, xAtHigh));
    b = Math.min(b, Math.max(xAtLow, xAtHigh));
  } else if (reg.intercept < y0 || reg.intercept > y1) {
    return null;
  }
  if (!(a < b)) return null;
  return [a, reg.slope * a + reg.intercept, b, reg.slope * b + reg.intercept];
}

export function renderScatter(input: RenderInput, size: Size): ReactElement {
  const { style, axes } = input;
  const description = describeScatter(input);
  const pts = toXY(input);
  const box = frame(size, Boolean(style.title || style.subtitle), { left: 66, bottom: 62 });
  const elements: ReactElement[] = [];

  if (pts.length === 0) {
    elements.push(emptyNote(size, "Nothing to plot yet."));
  } else {
    const xr = niceRange(pts.map((p) => p.x));
    const yr = niceRange(pts.map((p) => p.y));
    const sx = linear(xr.min, xr.max, box.x, box.x + box.width);
    const sy = linear(yr.min, yr.max, box.y + box.height, box.y);
    elements.push(...yGrid(box, yr.ticks, sy), ...xGrid(box, xr.ticks, sx));
    elements.push(...axisTitles(box, size, axisLabel(axes?.measure), axisLabel(axes?.measure2)));

    const reg = fit(pts, style.trendline !== false);
    if (reg) {
      const seg = clippedLine(reg, xr.min, xr.max, yr.min, yr.max);
      if (seg) {
        elements.push(
          <line key="trend" x1={sx(seg[0])} y1={sy(seg[1])} x2={sx(seg[2])} y2={sy(seg[3])} stroke={TEXT} strokeWidth={1.6} strokeDasharray="6 4" opacity={0.75} />,
        );
      }
      const sign = reg.intercept < 0 ? "−" : "+";
      elements.push(
        <text key="fit" x={box.x + 10} y={box.y + 16} fontFamily={FONT} fontSize={12} fill={TEXT}>
          {`y = ${formatSmart(reg.slope)}x ${sign} ${formatSmart(Math.abs(reg.intercept))}   R² = ${reg.r2.toFixed(2)}   n = ${reg.n}`}
        </text>,
      );
    }

    const colour = seriesColour(style.palette, 0);
    pts.forEach((p, i) => {
      elements.push(
        <circle key={`p-${i}`} cx={sx(p.x)} cy={sy(p.y)} r={5} fill={colour} fillOpacity={0.8} stroke="#ffffff" strokeWidth={1}>
          <title>{`${p.label}: (${formatSmart(p.x)}, ${formatSmart(p.y)})`}</title>
        </circle>,
      );
      if (style.showValues && pts.length <= 25) {
        elements.push(
          <text key={`l-${i}`} x={sx(p.x) + 8} y={sy(p.y) - 7} fontFamily={FONT} fontSize={10} fill={TEXT_MUTED}>
            {p.label.length > 14 ? `${p.label.slice(0, 13)}…` : p.label}
          </text>,
        );
      }
    });
  }

  return (
    <svg xmlns="http://www.w3.org/2000/svg" width={size.width} height={size.height} viewBox={`0 0 ${size.width} ${size.height}`} role="img" aria-label={description} data-artefact="scatter">
      {accessibleChildren(style.title, description)}
      {title(style.title, size.width, style.subtitle)}
      {elements}
    </svg>
  );
}
