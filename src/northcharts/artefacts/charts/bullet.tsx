import type { ReactElement } from "react";
import { seriesColour } from "../palettes";
import { formatSmart, niceExtent, truncate, type Size } from "../geometry";
import type { RenderInput } from "../types";
import { FONT, TEXT, TEXT_MUTED, accessibleChildren, title } from "./common";
import { axisLabel, axisTitles, emptyNote, frame, legendRow, linear, rowLayout, xGrid } from "./axes";

interface Row {
  label: string;
  actual: number;
  target: number;
}

function toRows(input: RenderInput): Row[] {
  return input.points
    .filter((p) => p.value2 !== undefined && Number.isFinite(p.value2))
    .map((p) => ({ label: p.label, actual: p.value, target: p.value2 as number }));
}

const attainment = (r: Row) => (r.target === 0 ? null : Math.round((r.actual / r.target) * 100));

/**
 * Rows whose sizes differ by more than 4x cannot share one axis without the small
 * ones shrinking to a speck, so each row then gets its own scale (and the chart says so).
 */
function needsOwnScales(rows: Row[]): boolean {
  const sizes = rows.map((r) => Math.max(Math.abs(r.actual), Math.abs(r.target))).filter((v) => v > 0);
  return sizes.length > 1 && Math.max(...sizes) / Math.min(...sizes) > 4;
}

export function describeBullet(input: RenderInput): string {
  const rows = toRows(input);
  const heading = input.style.title ? `Bullet chart "${input.style.title}"` : "Bullet chart";
  if (rows.length === 0) return `${heading} with no data.`;
  const met = rows.filter((r) => r.actual >= r.target).length;
  return `${heading} comparing actual values with targets for ${rows.length} items. ${met} of ${rows.length} met or beat the target.`;
}

export function renderBullet(input: RenderInput, size: Size): ReactElement {
  const { style, axes, unit } = input;
  const description = describeBullet(input);
  const rows = toRows(input);
  const ownScales = needsOwnScales(rows);
  const box = frame(size, Boolean(style.title || style.subtitle), { left: 156, right: style.showValues ? 140 : 28, bottom: 76 });
  const elements: ReactElement[] = [];

  if (rows.length === 0) {
    elements.push(emptyNote(size, "Nothing to plot yet."));
  } else {
    const shared = niceExtent(rows.flatMap((r) => [r.actual, r.target]));
    const { rowHeight, centre } = rowLayout(box, rows.length, 56);
    if (!ownScales) {
      const sx = linear(shared.min, shared.max, box.x, box.x + box.width);
      elements.push(...xGrid(box, shared.ticks, sx), ...axisTitles(box, size, axisLabel(axes?.measure), ""));
    }
    const barColour = seriesColour(style.palette, 0);
    rows.forEach((r, i) => {
      const cy = centre(i);
      const extent = ownScales ? niceExtent([r.actual, r.target]) : shared;
      const sx = linear(extent.min, extent.max, box.x, box.x + box.width);
      const trackH = rowHeight * 0.62;
      const barH = rowHeight * 0.26;
      const zero = sx(0);
      const end = sx(r.actual);
      const pct = attainment(r);
      elements.push(
        <g key={`r-${i}`}>
          <text x={box.x - 10} y={cy} textAnchor="end" dominantBaseline="middle" fontFamily={FONT} fontSize={12} fill={TEXT}>
            {truncate(r.label, 22)}
          </text>
          <rect x={box.x} y={cy - trackH / 2} width={box.width} height={trackH} fill="#eef1f5" rx={3} />
          <rect x={Math.min(zero, end)} y={cy - barH / 2} width={Math.max(1, Math.abs(end - zero))} height={barH} fill={barColour} rx={2}>
            <title>{`${r.label}: ${formatSmart(r.actual, unit)} against a target of ${formatSmart(r.target, unit)}`}</title>
          </rect>
          <rect x={sx(r.target) - 1.5} y={cy - trackH / 2} width={3} height={trackH} fill={TEXT} />
          {style.showValues ? (
            <text x={box.x + box.width + 10} y={cy} dominantBaseline="middle" fontFamily={FONT} fontSize={11} fill={TEXT}>
              <tspan fontWeight={600}>{pct === null ? "n/a" : `${pct}%`}</tspan>
              <tspan fill={TEXT_MUTED}>{`  ${formatSmart(r.actual)} / ${formatSmart(r.target)}`}</tspan>
            </text>
          ) : null}
        </g>,
      );
    });
    if (style.showValues) {
      elements.push(
        <text key="hdr" x={box.x + box.width + 10} y={box.y - 6} fontFamily={FONT} fontSize={10} fill={TEXT_MUTED}>
          % of target, actual / target
        </text>,
      );
    }
    elements.push(
      ...legendRow(
        [
          { label: axes?.measure?.name ?? "Actual", colour: barColour, shape: "bar" },
          { label: axes?.measure2?.name ?? "Target", colour: TEXT, shape: "tick" },
        ],
        box.x + box.width / 2,
        box.y + box.height + (ownScales ? 40 : 62),
      ),
    );
    if (ownScales) {
      elements.push(
        <text key="own" x={box.x + box.width / 2} y={box.y + box.height + 62} textAnchor="middle" fontFamily={FONT} fontSize={10} fill={TEXT_MUTED}>
          Each row has its own scale because the sizes differ widely.
        </text>,
      );
    }
  }

  return (
    <svg xmlns="http://www.w3.org/2000/svg" width={size.width} height={size.height} viewBox={`0 0 ${size.width} ${size.height}`} role="img" aria-label={description} data-artefact="bullet">
      {accessibleChildren(style.title, description)}
      {title(style.title, size.width, style.subtitle)}
      {elements}
    </svg>
  );
}
