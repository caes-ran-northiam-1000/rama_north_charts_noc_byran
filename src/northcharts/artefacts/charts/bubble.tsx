import type { ReactElement } from "react";
import { seriesColour } from "../palettes";
import { formatSmart, niceRange, type Size } from "../geometry";
import type { RenderInput } from "../types";
import { FONT, TEXT_MUTED, accessibleChildren, title } from "./common";
import { axisLabel, axisTitles, emptyNote, frame, linear, xGrid, yGrid } from "./axes";

interface Bubble {
  label: string;
  x: number;
  y: number;
  size: number;
}

function toBubbles(input: RenderInput): Bubble[] {
  const out: Bubble[] = [];
  for (const p of input.points) {
    if (p.value2 !== undefined && p.value3 !== undefined && p.value3 > 0) {
      out.push({ label: p.label, x: p.value, y: p.value2, size: p.value3 });
    }
  }
  return out;
}

export function describeBubble(input: RenderInput): string {
  const items = toBubbles(input);
  const heading = input.style.title ? `Bubble chart "${input.style.title}"` : "Bubble chart";
  if (items.length === 0) return `${heading} with no data.`;
  const biggest = items.reduce((a, b) => (b.size > a.size ? b : a), items[0]);
  const sizeName = input.axes?.measure3?.name ?? "size";
  return `${heading} of ${items.length} bubbles, ${input.axes?.measure2?.name ?? "y"} against ${input.axes?.measure?.name ?? "x"}, bubble area showing ${sizeName}. Largest: ${biggest.label}, ${formatSmart(biggest.size)}.`;
}

export function renderBubble(input: RenderInput, size: Size): ReactElement {
  const { style, axes } = input;
  const description = describeBubble(input);
  const items = toBubbles(input);
  const box = frame(size, Boolean(style.title || style.subtitle), { left: 66, bottom: 74 });
  const elements: ReactElement[] = [];

  if (items.length === 0) {
    elements.push(emptyNote(size, "Nothing to plot yet. Bubble sizes must be above zero."));
  } else {
    const padded = (values: number[]) => {
      const lo = Math.min(...values);
      const hi = Math.max(...values);
      const pad = (hi - lo || Math.abs(hi) || 1) * 0.08;
      return [lo - pad, hi + pad];
    };
    const xr = niceRange(padded(items.map((b) => b.x)));
    const yr = niceRange(padded(items.map((b) => b.y)));
    const sx = linear(xr.min, xr.max, box.x, box.x + box.width);
    const sy = linear(yr.min, yr.max, box.y + box.height, box.y);
    const maxSize = Math.max(...items.map((b) => b.size));
    // Area, not radius, carries the value, so a bubble twice as large reads as twice as big.
    const radius = (v: number) => 5 + 22 * Math.sqrt(v / maxSize);
    elements.push(...yGrid(box, yr.ticks, sy), ...xGrid(box, xr.ticks, sx));
    elements.push(...axisTitles(box, size, axisLabel(axes?.measure), axisLabel(axes?.measure2)));
    const colour = seriesColour(style.palette, 0);
    [...items]
      .map((b, i) => ({ b, i }))
      .sort((a, b) => b.b.size - a.b.size)
      .forEach(({ b, i }) => {
        elements.push(
          <circle key={`b-${i}`} cx={sx(b.x)} cy={sy(b.y)} r={radius(b.size)} fill={colour} fillOpacity={0.5} stroke={colour} strokeWidth={1.4}>
            <title>{`${b.label}: x ${formatSmart(b.x)}, y ${formatSmart(b.y)}, size ${formatSmart(b.size)}`}</title>
          </circle>,
        );
        if (style.showValues && items.length <= 25) {
          elements.push(
            <text key={`t-${i}`} x={sx(b.x)} y={sy(b.y) - radius(b.size) - 4} textAnchor="middle" fontFamily={FONT} fontSize={10} fill={TEXT_MUTED}>
              {b.label.length > 14 ? `${b.label.slice(0, 13)}…` : b.label}
            </text>,
          );
        }
      });
    elements.push(
      <text key="cap" x={box.x + box.width} y={box.y + box.height + 58} textAnchor="end" fontFamily={FONT} fontSize={11} fill={TEXT_MUTED}>
        {`Bubble area: ${axisLabel(axes?.measure3, "size")}`}
      </text>,
    );
  }

  return (
    <svg xmlns="http://www.w3.org/2000/svg" width={size.width} height={size.height} viewBox={`0 0 ${size.width} ${size.height}`} role="img" aria-label={description} data-artefact="bubble">
      {accessibleChildren(style.title, description)}
      {title(style.title, size.width, style.subtitle)}
      {elements}
    </svg>
  );
}
