import type { ReactElement } from "react";
import { formatNumber, truncate, type Size } from "../geometry";
import type { RenderInput } from "../types";
import { FONT, GRID, TEXT, TEXT_MUTED, accessibleChildren, plotSize, title } from "./common";

export const TABLE_MAX_ROWS = 14;

export function describeTable(input: RenderInput): string {
  const shown = input.points.slice(0, TABLE_MAX_ROWS);
  const rows = shown.map((p) => `${p.label} ${formatNumber(p.value, input.unit)}`);
  const more = input.points.length > shown.length ? ` and ${input.points.length - shown.length} more rows` : "";
  return `Table${input.style.title ? ` "${input.style.title}"` : ""} with ${input.points.length} rows: ${rows.join("; ")}${more}.`;
}

/** A readable table drawn as SVG so it exports with the other charts. */
export function renderTable(input: RenderInput, size: Size): ReactElement {
  const { points, unit, style } = input;
  const plot = plotSize(size, Boolean(style.title || style.subtitle));
  const description = describeTable(input);
  const shown = points.slice(0, TABLE_MAX_ROWS);
  const rowHeight = Math.min(30, Math.floor((plot.height - 40) / (shown.length + 1)));
  const left = 24;
  const right = size.width - 24;
  const valueX = right;
  const top = plot.top + 12;

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={size.width}
      height={size.height}
      viewBox={`0 0 ${size.width} ${size.height}`}
      role="img"
      aria-label={description}
      data-artefact="table"
    >
      {accessibleChildren(style.title, description)}
      <rect width={size.width} height={size.height} fill="#ffffff" />
      {title(style.title, size.width, style.subtitle)}
      <g fontFamily={FONT} fontSize={13}>
        <text x={left} y={top + rowHeight / 2} dominantBaseline="middle" fontWeight={600} fill={TEXT_MUTED}>
          Label
        </text>
        <text x={valueX} y={top + rowHeight / 2} textAnchor="end" dominantBaseline="middle" fontWeight={600} fill={TEXT_MUTED}>
          {unit ? `Value (${unit})` : "Value"}
        </text>
        <line x1={left} x2={right} y1={top + rowHeight} y2={top + rowHeight} stroke="#9ca3af" />
        {shown.map((point, index) => {
          const y = top + rowHeight * (index + 1);
          return (
            <g key={index}>
              {index > 0 ? <line x1={left} x2={right} y1={y} y2={y} stroke={GRID} /> : null}
              <text x={left} y={y + rowHeight / 2} dominantBaseline="middle" fill={TEXT}>
                <title>{point.label}</title>
                {truncate(point.label, Math.max(10, Math.floor(size.width / 10)))}
              </text>
              <text x={valueX} y={y + rowHeight / 2} textAnchor="end" dominantBaseline="middle" fill={TEXT}>
                {formatNumber(point.value, unit)}
              </text>
            </g>
          );
        })}
        {points.length > shown.length ? (
          <text x={left} y={top + rowHeight * (shown.length + 1) + 18} fill={TEXT_MUTED} fontSize={12}>
            {`${points.length - shown.length} more rows not shown`}
          </text>
        ) : null}
      </g>
    </svg>
  );
}
