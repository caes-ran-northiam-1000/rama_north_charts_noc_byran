import type { ReactElement } from "react";
import { formatNumber, niceCeiling, polar, type Size } from "../geometry";
import { seriesColour } from "../palettes";
import type { RenderInput } from "../types";
import { FONT, GRID, TEXT, TEXT_MUTED, accessibleChildren, plotSize, title } from "./common";

export function describeRadar(input: RenderInput): string {
  return `Radar chart${input.style.title ? ` "${input.style.title}"` : ""} with ${input.points.length} dimensions.`;
}

export function renderRadar(input: RenderInput, size: Size): ReactElement {
  const { points, unit, style } = input;
  const plot = plotSize(size, Boolean(style.title || style.subtitle));
  const cx = size.width / 2;
  const cy = plot.top + plot.height / 2 + 4;
  const radius = Math.max(36, Math.min(size.width * 0.31, plot.height * 0.36));
  const max = niceCeiling(Math.max(0, ...points.map((point) => point.value)));
  const colour = seriesColour(style.palette, 0);
  const angleFor = (index: number) => (index / Math.max(points.length, 1)) * Math.PI * 2;
  const coords = points.map((point, index) => {
    const at = polar(cx, cy, radius * (point.value / max), angleFor(index));
    return { ...at, point, angle: angleFor(index) };
  });
  const polygon = coords.map((point) => `${point.x.toFixed(2)},${point.y.toFixed(2)}`).join(" ");

  return (
    <svg xmlns="http://www.w3.org/2000/svg" width={size.width} height={size.height} viewBox={`0 0 ${size.width} ${size.height}`} role="img" aria-label={describeRadar(input)} data-artefact="radar">
      {accessibleChildren(style.title, describeRadar(input))}
      <rect width={size.width} height={size.height} fill="#ffffff" />
      {title(style.title, size.width, style.subtitle)}
      {[0.25, 0.5, 0.75, 1].map((ratio) => (
        <polygon key={ratio} points={points.map((_, index) => {
          const at = polar(cx, cy, radius * ratio, angleFor(index));
          return `${at.x.toFixed(2)},${at.y.toFixed(2)}`;
        }).join(" ")} fill="none" stroke={GRID} />
      ))}
      {points.map((point, index) => {
        const outer = polar(cx, cy, radius, angleFor(index));
        const label = polar(cx, cy, radius + 20, angleFor(index));
        const anchor = Math.abs(label.x - cx) < 8 ? "middle" : label.x > cx ? "start" : "end";
        return (
          <g key={point.label}>
            <line x1={cx} y1={cy} x2={outer.x} y2={outer.y} stroke={GRID} />
            <text x={label.x} y={label.y} textAnchor={anchor} dominantBaseline="middle" fontFamily={FONT} fontSize={12} fill={TEXT}>
              {point.label.length > 18 ? `${point.label.slice(0, 17)}…` : point.label}
            </text>
          </g>
        );
      })}
      <polygon points={polygon} fill={colour} fillOpacity={0.2} stroke={colour} strokeWidth={2.5} strokeLinejoin="round" />
      {coords.map((point, index) => (
        <g key={`point-${index}`}>
          <circle cx={point.x} cy={point.y} r={4} fill="#ffffff" stroke={colour} strokeWidth={2}>
            <title>{`${point.point.label}: ${formatNumber(point.point.value, unit)}`}</title>
          </circle>
          {style.showValues ? <text x={point.x} y={point.y - 9} textAnchor="middle" fontFamily={FONT} fontSize={10} fontWeight={600} fill={TEXT}>{formatNumber(point.point.value, unit)}</text> : null}
        </g>
      ))}
      <text x={cx} y={size.height - 12} textAnchor="middle" fontFamily={FONT} fontSize={10} fill={TEXT_MUTED}>Scale: 0–{formatNumber(max, unit)}</text>
    </svg>
  );
}
