import type { ReactElement } from "react";
import { formatNumber, niceExtent, truncate, type Size } from "../geometry";
import { seriesColour } from "../palettes";
import type { RenderInput } from "../types";
import { FONT, GRID, TEXT, TEXT_MUTED, accessibleChildren, plotSize, title } from "./common";

export function describeLollipop(input: RenderInput): string {
  return `Lollipop chart${input.style.title ? ` "${input.style.title}"` : ""} comparing ${input.points.length} values.`;
}

export function renderLollipop(input: RenderInput, size: Size): ReactElement {
  const { points, unit, style } = input;
  const plot = plotSize(size, Boolean(style.title || style.subtitle));
  const extent = niceExtent(points.map((point) => point.value));
  const box = { x: 150, y: plot.top + 12, width: size.width - 178, height: Math.max(1, plot.height - 56) };
  const scaleX = (value: number) => box.x + ((value - extent.min) / (extent.max - extent.min)) * box.width;
  const zeroX = scaleX(0);
  const slot = box.height / Math.max(points.length, 1);

  return (
    <svg xmlns="http://www.w3.org/2000/svg" width={size.width} height={size.height} viewBox={`0 0 ${size.width} ${size.height}`} role="img" aria-label={describeLollipop(input)} data-artefact="lollipop">
      {accessibleChildren(style.title, describeLollipop(input))}
      <rect width={size.width} height={size.height} fill="#ffffff" />
      {title(style.title, size.width, style.subtitle)}
      {extent.ticks.map((tick) => {
        const x = scaleX(tick);
        return (
          <g key={`tick-${tick}`}>
            <line x1={x} x2={x} y1={box.y} y2={box.y + box.height} stroke={tick === 0 ? "#9aa9bc" : GRID} strokeWidth={tick === 0 ? 1.4 : 1} />
            <text x={x} y={box.y + box.height + 20} textAnchor="middle" fontFamily={FONT} fontSize={11} fill={TEXT_MUTED}>{formatNumber(tick, unit)}</text>
          </g>
        );
      })}
      {points.map((point, index) => {
        const x = scaleX(point.value);
        const y = box.y + (index + 0.5) * slot;
        const colour = seriesColour(style.palette, index);
        return (
          <g key={`point-${index}`}>
            <text x={box.x - 12} y={y} textAnchor="end" dominantBaseline="middle" fontFamily={FONT} fontSize={12} fill={TEXT}><title>{point.label}</title>{truncate(point.label, 20)}</text>
            <line x1={zeroX} x2={x} y1={y} y2={y} stroke={colour} strokeWidth={3} strokeLinecap="round" opacity={0.65} />
            <circle cx={x} cy={y} r={6} fill={colour} stroke="#ffffff" strokeWidth={2}>
              <title>{`${point.label}: ${formatNumber(point.value, unit)}`}</title>
            </circle>
            {style.showValues ? <text x={x + (point.value >= 0 ? 10 : -10)} y={y - 10} textAnchor={point.value >= 0 ? "start" : "end"} fontFamily={FONT} fontSize={11} fontWeight={600} fill={TEXT}>{formatNumber(point.value, unit)}</text> : null}
          </g>
        );
      })}
    </svg>
  );
}
