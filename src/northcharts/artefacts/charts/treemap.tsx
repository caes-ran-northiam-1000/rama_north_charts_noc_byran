import type { ReactElement } from "react";
import { formatNumber, truncate, type Size } from "../geometry";
import { seriesColour } from "../palettes";
import type { RenderInput } from "../types";
import { FONT, TEXT, accessibleChildren, plotSize, title } from "./common";

interface Rect { x: number; y: number; width: number; height: number; index: number; }

function layout(points: RenderInput["points"], x: number, y: number, width: number, height: number, indexes: number[], vertical: boolean): Rect[] {
  if (indexes.length === 0) return [];
  if (indexes.length === 1) return [{ x, y, width, height, index: indexes[0] }];
  const total = indexes.reduce((sum, index) => sum + points[index].value, 0);
  let leftTotal = 0;
  let split = 1;
  let bestDifference = Number.POSITIVE_INFINITY;
  for (let i = 1; i < indexes.length; i += 1) {
    leftTotal += points[indexes[i - 1]].value;
    const difference = Math.abs(total / 2 - leftTotal);
    if (difference < bestDifference) { bestDifference = difference; split = i; }
  }
  const first = indexes.slice(0, split);
  const second = indexes.slice(split);
  const firstTotal = first.reduce((sum, index) => sum + points[index].value, 0);
  const ratio = total > 0 ? firstTotal / total : 0.5;
  if (vertical) {
    const firstWidth = width * ratio;
    return [
      ...layout(points, x, y, firstWidth, height, first, !vertical),
      ...layout(points, x + firstWidth, y, width - firstWidth, height, second, !vertical),
    ];
  }
  const firstHeight = height * ratio;
  return [
    ...layout(points, x, y, width, firstHeight, first, !vertical),
    ...layout(points, x, y + firstHeight, width, height - firstHeight, second, !vertical),
  ];
}

export function describeTreemap(input: RenderInput): string {
  return `Treemap${input.style.title ? ` "${input.style.title}"` : ""} with ${input.points.length} categories, sized by value.`;
}

export function renderTreemap(input: RenderInput, size: Size): ReactElement {
  const { points, unit, style } = input;
  const plot = plotSize(size, Boolean(style.title || style.subtitle));
  const margin = 12;
  const gap = 3;
  const rects = layout(points, margin, plot.top + 8, size.width - margin * 2, plot.height - 16, points.map((_, index) => index).sort((a, b) => points[b].value - points[a].value), true);

  return (
    <svg xmlns="http://www.w3.org/2000/svg" width={size.width} height={size.height} viewBox={`0 0 ${size.width} ${size.height}`} role="img" aria-label={describeTreemap(input)} data-artefact="treemap">
      {accessibleChildren(style.title, describeTreemap(input))}
      <rect width={size.width} height={size.height} fill="#ffffff" />
      {title(style.title, size.width, style.subtitle)}
      {rects.map((rect) => {
        const point = points[rect.index];
        const innerX = rect.x + gap;
        const innerY = rect.y + gap;
        const innerWidth = Math.max(1, rect.width - gap * 2);
        const innerHeight = Math.max(1, rect.height - gap * 2);
        const canLabel = innerWidth > 46 && innerHeight > 30;
        const colour = seriesColour(style.palette, rect.index);
        return (
          <g key={`tile-${rect.index}`}>
            <rect x={innerX} y={innerY} width={innerWidth} height={innerHeight} rx={5} fill={colour}>
              <title>{`${point.label}: ${formatNumber(point.value, unit)}`}</title>
            </rect>
            {canLabel ? <text x={innerX + 9} y={innerY + 18} fontFamily={FONT} fontSize={Math.min(13, Math.max(9, innerWidth / 13))} fontWeight={600} fill="#ffffff">{truncate(point.label, Math.max(5, Math.floor(innerWidth / 7)))}</text> : null}
            {canLabel && style.showValues && innerHeight > 48 ? <text x={innerX + 9} y={innerY + 36} fontFamily={FONT} fontSize={11} fill="#ffffff">{formatNumber(point.value, unit)}</text> : null}
          </g>
        );
      })}
      <text x={size.width - 14} y={size.height - 8} textAnchor="end" fontFamily={FONT} fontSize={9} fill={TEXT}>Area represents value</text>
    </svg>
  );
}
