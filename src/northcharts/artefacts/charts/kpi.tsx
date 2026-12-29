import type { ReactElement } from "react";
import { seriesColour } from "../palettes";
import { formatNumber, share, truncate, type Size } from "../geometry";
import type { RenderInput } from "../types";
import { FONT, TEXT, TEXT_MUTED, accessibleChildren, plotSize, title } from "./common";

export function describeKpi(input: RenderInput): string {
  const total = input.points.reduce((sum, p) => sum + p.value, 0);
  const parts = input.points.map((p) => `${p.label} ${formatNumber(p.value, input.unit)}`);
  return `Key figures${input.style.title ? ` for ${input.style.title}` : ""}: ${parts.join("; ")}. Combined ${formatNumber(total, input.unit)}.`;
}

/** One tile per metric, with its value and its share of the combined total. */
export function renderKpi(input: RenderInput, size: Size): ReactElement {
  const { points, unit, style } = input;
  const plot = plotSize(size, Boolean(style.title || style.subtitle));
  const description = describeKpi(input);
  const total = points.reduce((sum, p) => sum + p.value, 0);
  const columns = Math.min(3, Math.max(1, points.length));
  const rows = Math.ceil(points.length / columns);
  const gap = 16;
  const tileWidth = (size.width - 32 - gap * (columns - 1)) / columns;
  const tileHeight = Math.min(150, (plot.height - gap * (rows - 1) - 8) / rows);

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={size.width}
      height={size.height}
      viewBox={`0 0 ${size.width} ${size.height}`}
      role="img"
      aria-label={description}
      data-artefact="kpi"
    >
      {accessibleChildren(style.title, description)}
      <rect width={size.width} height={size.height} fill="#ffffff" />
      {title(style.title, size.width, style.subtitle)}
      {points.map((point, index) => {
        const col = index % columns;
        const row = Math.floor(index / columns);
        const x = 16 + col * (tileWidth + gap);
        const y = plot.top + 8 + row * (tileHeight + gap);
        const colour = seriesColour(style.palette, index);
        const barWidth = (tileWidth - 32) * (share(point.value, total) / 100);
        return (
          <g key={index}>
            <rect x={x} y={y} width={tileWidth} height={tileHeight} rx={10} fill="#f8fafc" stroke="#d9dde3" />
            <rect x={x} y={y} width={6} height={tileHeight} rx={3} fill={colour} />
            <text x={x + 20} y={y + 30} fontFamily={FONT} fontSize={13} fill={TEXT_MUTED}>
              {truncate(point.label, Math.max(6, Math.floor(tileWidth / 9)))}
            </text>
            <text x={x + 20} y={y + tileHeight / 2 + 12} fontFamily={FONT} fontSize={34} fontWeight={700} fill={TEXT}>
              {formatNumber(point.value, unit)}
            </text>
            {style.showValues ? (
              <>
                <rect x={x + 16} y={y + tileHeight - 24} width={tileWidth - 32} height={6} rx={3} fill="#e4e7ec" />
                <rect x={x + 16} y={y + tileHeight - 24} width={Math.max(0, barWidth)} height={6} rx={3} fill={colour} />
                <text x={x + 16} y={y + tileHeight - 8} fontFamily={FONT} fontSize={12} fill={TEXT_MUTED}>
                  {`${share(point.value, total).toFixed(1)}% of total`}
                </text>
              </>
            ) : null}
          </g>
        );
      })}
    </svg>
  );
}
