import type { ReactElement } from "react";
import { seriesColour } from "../palettes";
import { formatSmart, niceRange, truncate, type Size } from "../geometry";
import type { RenderInput } from "../types";
import { FONT, TEXT, accessibleChildren, title } from "./common";
import { axisTitles, emptyNote, frame, legendRow, linear, rowLayout, xGrid } from "./axes";

interface Row {
  label: string;
  from: number;
  to: number;
}

function toRows(input: RenderInput): Row[] {
  return input.points
    .filter((p) => p.value2 !== undefined && Number.isFinite(p.value2))
    .map((p) => ({ label: p.label, from: p.value, to: p.value2 as number }));
}

export function describeDumbbell(input: RenderInput): string {
  const rows = toRows(input);
  const heading = input.style.title ? `Dumbbell chart "${input.style.title}"` : "Dumbbell chart";
  if (rows.length === 0) return `${heading} with no data.`;
  const from = input.axes?.measure?.name ?? "first value";
  const to = input.axes?.measure2?.name ?? "second value";
  const up = rows.filter((r) => r.to > r.from).length;
  const biggest = rows.reduce((a, b) => (Math.abs(b.to - b.from) > Math.abs(a.to - a.from) ? b : a), rows[0]);
  return `${heading} comparing ${from} with ${to} for ${rows.length} items. ${up} increased. Largest change: ${biggest.label}, ${formatSmart(biggest.to - biggest.from)}.`;
}

/** Two dots joined by a line per row: a clean before/after comparison. */
export function renderDumbbell(input: RenderInput, size: Size): ReactElement {
  const { style, axes } = input;
  const description = describeDumbbell(input);
  const rows = toRows(input);
  const box = frame(size, Boolean(style.title || style.subtitle), { left: 156, right: style.showValues ? 76 : 28, bottom: 80 });
  const elements: ReactElement[] = [];

  if (rows.length === 0) {
    elements.push(emptyNote(size, "Nothing to plot yet."));
  } else {
    const xr = niceRange(rows.flatMap((r) => [r.from, r.to]));
    const sx = linear(xr.min, xr.max, box.x, box.x + box.width);
    const { rowHeight, centre } = rowLayout(box, rows.length, 40);
    const c1 = seriesColour(style.palette, 0);
    const c2 = seriesColour(style.palette, 1);
    elements.push(...xGrid(box, xr.ticks, sx));
    elements.push(...axisTitles(box, size, axes?.measure?.unit ?? "", ""));
    rows.forEach((r, i) => {
      const cy = centre(i);
      const delta = r.to - r.from;
      elements.push(
        <g key={`r-${i}`}>
          <text x={box.x - 10} y={cy} textAnchor="end" dominantBaseline="middle" fontFamily={FONT} fontSize={12} fill={TEXT}>
            {truncate(r.label, 22)}
          </text>
          <line x1={sx(r.from)} x2={sx(r.to)} y1={cy} y2={cy} stroke="#9aa9bc" strokeWidth={3} strokeLinecap="round" />
          <circle cx={sx(r.from)} cy={cy} r={Math.min(7, rowHeight * 0.3)} fill={c1} stroke="#ffffff" strokeWidth={1.2}>
            <title>{`${r.label}, ${axes?.measure?.name ?? "from"}: ${formatSmart(r.from)}`}</title>
          </circle>
          <circle cx={sx(r.to)} cy={cy} r={Math.min(7, rowHeight * 0.3)} fill={c2} stroke="#ffffff" strokeWidth={1.2}>
            <title>{`${r.label}, ${axes?.measure2?.name ?? "to"}: ${formatSmart(r.to)}`}</title>
          </circle>
          {style.showValues ? (
            <text x={box.x + box.width + 10} y={cy} dominantBaseline="middle" fontFamily={FONT} fontSize={11} fontWeight={600} fill={TEXT}>
              {`${delta >= 0 ? "+" : "−"}${formatSmart(Math.abs(delta))}`}
            </text>
          ) : null}
        </g>,
      );
    });
    elements.push(
      ...legendRow(
        [
          { label: axes?.measure?.name ?? "From", colour: c1, shape: "dot" },
          { label: axes?.measure2?.name ?? "To", colour: c2, shape: "dot" },
        ],
        box.x + box.width / 2,
        box.y + box.height + 62,
      ),
    );
  }

  return (
    <svg xmlns="http://www.w3.org/2000/svg" width={size.width} height={size.height} viewBox={`0 0 ${size.width} ${size.height}`} role="img" aria-label={description} data-artefact="dumbbell">
      {accessibleChildren(style.title, description)}
      {title(style.title, size.width, style.subtitle)}
      {elements}
    </svg>
  );
}
