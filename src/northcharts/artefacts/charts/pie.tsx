import type { ReactElement } from "react";
import { seriesColour } from "../palettes";
import { formatNumber, polar, sectorPath, share, type Size } from "../geometry";
import type { RenderInput } from "../types";
import { FONT, accessibleChildren, describeComparison, plotSize, title, TEXT, TEXT_MUTED } from "./common";

const LEGEND_WIDTH = 190;
const MIN_LABEL_SHARE = 6;

export function describePie(input: RenderInput): string {
  return describeComparison("Pie chart", input);
}

/** Renders a pie (innerRatio 0) or a donut (innerRatio between 0 and 1). */
export function renderPie(
  input: RenderInput,
  size: Size,
  innerRatio: number,
  id: "pie" | "donut" = "pie",
): ReactElement {
  const { points, unit, style } = input;
  const plot = plotSize(size, Boolean(style.title || style.subtitle));
  const total = points.reduce((sum, p) => sum + p.value, 0);
  const legendWidth = style.legend ? LEGEND_WIDTH : 0;
  const availableWidth = size.width - legendWidth;
  const radius = Math.max(0, Math.min(availableWidth, plot.height) / 2 - 24);
  const cx = availableWidth / 2;
  const cy = plot.top + plot.height / 2;
  const inner = radius * innerRatio;
  const description = describePie(input);

  const slices = buildSlices(points, total);

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={size.width}
      height={size.height}
      viewBox={`0 0 ${size.width} ${size.height}`}
      role="img"
      aria-label={description}
      data-artefact={id}
    >
      {accessibleChildren(style.title, description)}
      <rect width={size.width} height={size.height} fill="#ffffff" />
      {title(style.title, size.width, style.subtitle)}

      {total > 0 && slices.length === 1 ? (
        <circle cx={cx} cy={cy} r={radius} fill={seriesColour(style.palette, 0)} />
      ) : null}

      {total > 0 && slices.length > 1
        ? slices.map((slice) => (
            <path
              key={slice.index}
              d={sectorPath(cx, cy, radius, inner, slice.start, slice.end)}
              fill={seriesColour(style.palette, slice.index)}
              stroke="#ffffff"
              strokeWidth={2}
            >
              <title>{`${slice.label}: ${formatNumber(slice.value, unit)} (${share(slice.value, total).toFixed(1)}%)`}</title>
            </path>
          ))
        : null}

      {style.showValues && total > 0
        ? slices
            .filter((slice) => share(slice.value, total) >= MIN_LABEL_SHARE)
            .map((slice) => {
              const mid = (slice.start + slice.end) / 2;
              const labelRadius = inner > 0 ? (radius + inner) / 2 : radius * 0.62;
              const at = polar(cx, cy, labelRadius, mid);
              return (
                <text
                  key={`v-${slice.index}`}
                  x={at.x}
                  y={at.y}
                  textAnchor="middle"
                  dominantBaseline="middle"
                  fontFamily={FONT}
                  fontSize={13}
                  fontWeight={600}
                  fill="#ffffff"
                  stroke="rgba(0,0,0,0.25)"
                  strokeWidth={2}
                  paintOrder="stroke"
                >
                  {formatNumber(slice.value, unit)}
                </text>
              );
            })
        : null}

      {style.legend
        ? slices.map((slice, row) => {
            const y = plot.top + 16 + row * 22;
            const x = availableWidth + 16;
            return (
              <g key={`l-${slice.index}`}>
                <rect x={x} y={y - 9} width={12} height={12} rx={2} fill={seriesColour(style.palette, slice.index)} />
                <text x={x + 20} y={y} dominantBaseline="middle" fontFamily={FONT} fontSize={13} fill={TEXT}>
                  {slice.label}
                </text>
                <text
                  x={x + 20}
                  y={y + 12}
                  dominantBaseline="middle"
                  fontFamily={FONT}
                  fontSize={11}
                  fill={TEXT_MUTED}
                >
                  {`${formatNumber(slice.value, unit)} · ${share(slice.value, total).toFixed(1)}%`}
                </text>
              </g>
            );
          })
        : null}
    </svg>
  );
}

interface Slice {
  index: number;
  label: string;
  value: number;
  start: number;
  end: number;
}

/** Converts values to angles. Kept outside render so it can be unit tested. */
export function buildSlices(points: RenderInput["points"], total: number): Slice[] {
  if (total <= 0) return [];
  let angle = 0;
  return points.map((point, index) => {
    const sweep = (point.value / total) * Math.PI * 2;
    const slice = { index, label: point.label, value: point.value, start: angle, end: angle + sweep };
    angle += sweep;
    return slice;
  });
}

