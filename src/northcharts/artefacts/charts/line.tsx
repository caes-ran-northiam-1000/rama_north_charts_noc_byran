import type { ReactElement } from "react";
import { seriesColour } from "../palettes";
import { boundedExtent, formatNumber, truncate, type Size } from "../geometry";
import type { RenderInput } from "../types";
import { FONT, GRID, TEXT, TEXT_MUTED, accessibleChildren, describeComparison, plotSize, title } from "./common";

export function describeLine(input: RenderInput): string {
  return describeComparison("Line chart", input).replace(/Largest:/, "Highest:");
}

interface LineOptions {
  id?: "line" | "area";
  filled?: boolean;
  colour?: string;
  description?: string;
}

/** Line and area charts support positive and negative series without clipping data. */
export function renderLine(input: RenderInput, size: Size, options: LineOptions = {}): ReactElement {
  const { points, unit, style } = input;
  const plot = plotSize(size, Boolean(style.title || style.subtitle));
  const description = options.description ?? describeLine(input);
  const extent = boundedExtent(points.map((point) => point.value), style.axisMin, style.axisMax, true);
  const box = {
    x: 58,
    y: plot.top + 8,
    width: size.width - 58 - 24,
    height: Math.max(1, plot.height - 48),
  };
  const step = points.length > 1 ? box.width / (points.length - 1) : 0;
  const scaleY = (value: number) => box.y + ((extent.max - value) / (extent.max - extent.min)) * box.height;
  const colour = options.colour ?? seriesColour(style.palette, 0);
  const coords = points.map((point, index) => ({
    x: points.length > 1 ? box.x + index * step : box.x + box.width / 2,
    y: scaleY(point.value),
    point,
  }));
  const path = coords.map((point, index) => `${index === 0 ? "M" : "L"} ${point.x.toFixed(2)} ${point.y.toFixed(2)}`).join(" ");
  const baseline = scaleY(0);
  const areaPath = coords.length > 0
    ? `${path} L ${coords[coords.length - 1].x.toFixed(2)} ${baseline.toFixed(2)} L ${coords[0].x.toFixed(2)} ${baseline.toFixed(2)} Z`
    : "";

  return (
    <svg xmlns="http://www.w3.org/2000/svg" width={size.width} height={size.height} viewBox={`0 0 ${size.width} ${size.height}`} role="img" aria-label={description} data-artefact={options.id ?? "line"}>
      {accessibleChildren(style.title, description)}
      <rect width={size.width} height={size.height} fill="#ffffff" />
      {title(style.title, size.width, style.subtitle)}
      {extent.ticks.map((tick) => {
        const y = scaleY(tick);
        return (
          <g key={`g-${tick}`}>
            <line x1={box.x} x2={box.x + box.width} y1={y} y2={y} stroke={tick === 0 ? "#9aa9bc" : style.showGridlines === false ? "transparent" : GRID} strokeWidth={tick === 0 ? 1.4 : 1} />
            <text x={box.x - 9} y={y} textAnchor="end" dominantBaseline="middle" fontFamily={FONT} fontSize={11} fill={TEXT_MUTED}>
              {formatNumber(tick, unit)}
            </text>
          </g>
        );
      })}
      {options.filled && coords.length > 1 ? <path d={areaPath} fill={colour} fillOpacity={0.18} /> : null}
      {coords.length > 1 ? <path d={path} fill="none" stroke={colour} strokeWidth={2.8} strokeLinejoin="round" strokeLinecap="round" /> : null}
      {coords.map((point, index) => (
        <g key={`p-${index}`}>
          <circle cx={point.x} cy={point.y} r={4.5} fill="#ffffff" stroke={colour} strokeWidth={2}>
            <title>{`${point.point.label}: ${formatNumber(point.point.value, unit)}`}</title>
          </circle>
          {style.showValues ? (
            <text x={point.x} y={point.point.value >= 0 ? point.y - 10 : point.y + 17} textAnchor="middle" fontFamily={FONT} fontSize={12} fontWeight={600} fill={TEXT}>
              {formatNumber(point.point.value, unit)}
            </text>
          ) : null}
          <text x={point.x} y={box.y + box.height + 20} textAnchor="middle" fontFamily={FONT} fontSize={12} fill={TEXT}>
            <title>{point.point.label}</title>
            {truncate(point.point.label, 12)}
          </text>
        </g>
      ))}
    </svg>
  );
}
