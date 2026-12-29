import type { ReactElement } from "react";
import { formatNumber, niceCeiling, truncate, type Size } from "../geometry";
import { seriesColour } from "../palettes";
import type { RenderInput } from "../types";
import { FONT, TEXT, TEXT_MUTED, accessibleChildren, plotSize, title } from "./common";

export function describeFunnel(input: RenderInput): string {
  return `Funnel chart${input.style.title ? ` "${input.style.title}"` : ""} with ${input.points.length} ordered stages.`;
}

/** Ordered stage bars; their widths encode each stage's value against the largest stage. */
export function renderFunnel(input: RenderInput, size: Size): ReactElement {
  const { points, unit, style } = input;
  const plot = plotSize(size, Boolean(style.title || style.subtitle));
  const visiblePoints = points.slice(0, 12);
  const max = niceCeiling(Math.max(0, ...visiblePoints.map((point) => point.value)));
  const rowHeight = Math.min(48, (plot.height - 38) / Math.max(visiblePoints.length, 1));
  const barHeight = Math.max(8, rowHeight * 0.68);
  const centerX = size.width / 2;
  const maxWidth = size.width * 0.62;
  const startY = plot.top + 12;

  return (
    <svg xmlns="http://www.w3.org/2000/svg" width={size.width} height={size.height} viewBox={`0 0 ${size.width} ${size.height}`} role="img" aria-label={describeFunnel(input)} data-artefact="funnel">
      {accessibleChildren(style.title, describeFunnel(input))}
      <rect width={size.width} height={size.height} fill="#ffffff" />
      {title(style.title, size.width, style.subtitle)}
      {visiblePoints.map((point, index) => {
        const width = Math.max(12, (point.value / max) * maxWidth);
        const y = startY + index * rowHeight;
        const x = centerX - width / 2;
        const colour = seriesColour(style.palette, index);
        return (
          <g key={`stage-${index}`}>
            <rect x={x} y={y} width={width} height={barHeight} rx={6} fill={colour}>
              <title>{`${point.label}: ${formatNumber(point.value, unit)}`}</title>
            </rect>
            <text x={centerX} y={y + barHeight / 2} textAnchor="middle" dominantBaseline="middle" fontFamily={FONT} fontSize={12} fontWeight={600} fill="#ffffff">
              {truncate(point.label, Math.max(8, Math.floor(width / 8)))}
            </text>
            {style.showValues ? <text x={centerX + maxWidth / 2 + 12} y={y + barHeight / 2} dominantBaseline="middle" fontFamily={FONT} fontSize={12} fill={TEXT}>{formatNumber(point.value, unit)}</text> : null}
            {index < visiblePoints.length - 1 ? <text x={centerX} y={y + rowHeight - 2} textAnchor="middle" fontFamily={FONT} fontSize={10} fill={TEXT_MUTED}>↓</text> : null}
          </g>
        );
      })}
      {points.length > visiblePoints.length ? (
        <text x={size.width / 2} y={size.height - 7} textAnchor="middle" fontFamily={FONT} fontSize={10} fill={TEXT_MUTED}>
          Showing first {visiblePoints.length} of {points.length} stages
        </text>
      ) : null}
    </svg>
  );
}
