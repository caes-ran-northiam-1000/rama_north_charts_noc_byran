import type { ReactElement } from "react";
import { seriesColour } from "../palettes";
import { formatSmart, niceRange, truncate, type Size } from "../geometry";
import type { RenderInput } from "../types";
import { FONT, TEXT, TEXT_MUTED, accessibleChildren, title } from "./common";
import { axisLabel, axisTitles, emptyNote, frame, linear, rowLayout, xGrid } from "./axes";

interface Row {
  label: string;
  est: number;
  lo: number;
  hi: number;
}

function toRows(input: RenderInput): Row[] {
  return input.points
    .filter((p) => p.value2 !== undefined && Number.isFinite(p.value2))
    .map((p) => {
      const e = Math.abs(p.value2 as number);
      return { label: p.label, est: p.value, lo: p.value - e, hi: p.value + e };
    });
}

const referenceOf = (input: RenderInput) =>
  typeof input.style.referenceValue === "number" && Number.isFinite(input.style.referenceValue) ? input.style.referenceValue : 0;

export function describeForest(input: RenderInput): string {
  const rows = toRows(input);
  const heading = input.style.title ? `Forest plot "${input.style.title}"` : "Forest plot";
  if (rows.length === 0) return `${heading} with no data.`;
  const ref = referenceOf(input);
  const clear = rows.filter((r) => r.lo > ref || r.hi < ref).length;
  return `${heading} of ${rows.length} estimates with intervals. ${clear} of ${rows.length} intervals do not cross the reference value ${formatSmart(ref)}.`;
}

/** Estimate (square) with a symmetric interval (whisker) per row, and a dashed line at the reference value. */
export function renderForest(input: RenderInput, size: Size): ReactElement {
  const { style, axes } = input;
  const description = describeForest(input);
  const rows = toRows(input);
  const ref = referenceOf(input);
  const box = frame(size, Boolean(style.title || style.subtitle), { left: 160, right: style.showValues ? 150 : 28, bottom: 76 });
  const elements: ReactElement[] = [];

  if (rows.length === 0) {
    elements.push(emptyNote(size, "Nothing to plot yet."));
  } else {
    const xr = niceRange([ref, ...rows.flatMap((r) => [r.lo, r.hi])]);
    const sx = linear(xr.min, xr.max, box.x, box.x + box.width);
    const { rowHeight, centre } = rowLayout(box, rows.length, 36);
    elements.push(...xGrid(box, xr.ticks, sx));
    elements.push(...axisTitles(box, size, axisLabel(axes?.measure), ""));
    const colour = seriesColour(style.palette, 0);
    rows.forEach((r, i) => {
      const cy = centre(i);
      const cap = Math.min(10, rowHeight * 0.4);
      elements.push(
        <g key={`r-${i}`}>
          <text x={box.x - 10} y={cy} textAnchor="end" dominantBaseline="middle" fontFamily={FONT} fontSize={12} fill={TEXT}>
            {truncate(r.label, 24)}
          </text>
          <line x1={sx(r.lo)} x2={sx(r.hi)} y1={cy} y2={cy} stroke={colour} strokeWidth={2} />
          <line x1={sx(r.lo)} x2={sx(r.lo)} y1={cy - cap / 2} y2={cy + cap / 2} stroke={colour} strokeWidth={2} />
          <line x1={sx(r.hi)} x2={sx(r.hi)} y1={cy - cap / 2} y2={cy + cap / 2} stroke={colour} strokeWidth={2} />
          <rect x={sx(r.est) - 5} y={cy - 5} width={10} height={10} fill={colour}>
            <title>{`${r.label}: ${formatSmart(r.est)} [${formatSmart(r.lo)}, ${formatSmart(r.hi)}]`}</title>
          </rect>
          {style.showValues ? (
            <text x={box.x + box.width + 12} y={cy} dominantBaseline="middle" fontFamily={FONT} fontSize={11} fill={TEXT_MUTED}>
              {`${formatSmart(r.est)} [${formatSmart(r.lo)}, ${formatSmart(r.hi)}]`}
            </text>
          ) : null}
        </g>,
      );
    });
    elements.push(
      <line key="ref" x1={sx(ref)} x2={sx(ref)} y1={box.y} y2={box.y + box.height} stroke={TEXT} strokeWidth={1.4} strokeDasharray="5 4" />,
      <text key="ref-l" x={sx(ref)} y={box.y - 5} textAnchor="middle" fontFamily={FONT} fontSize={10} fill={TEXT_MUTED}>
        {`Reference ${formatSmart(ref)}`}
      </text>,
      <text key="cap" x={box.x + box.width / 2} y={box.y + box.height + 56} textAnchor="middle" fontFamily={FONT} fontSize={11} fill={TEXT_MUTED}>
        {`Whiskers: ± ${axes?.measure2?.name ?? "interval"}`}
      </text>,
    );
  }

  return (
    <svg xmlns="http://www.w3.org/2000/svg" width={size.width} height={size.height} viewBox={`0 0 ${size.width} ${size.height}`} role="img" aria-label={description} data-artefact="forest">
      {accessibleChildren(style.title, description)}
      {title(style.title, size.width, style.subtitle)}
      {elements}
    </svg>
  );
}
