import type { ReactElement } from "react";
import { seriesColour } from "../palettes";
import { boundedExtent, formatNumber, truncate, type Size } from "../geometry";
import type { RenderInput } from "../types";
import { FONT, GRID, TEXT, TEXT_MUTED, accessibleChildren, describeComparison, plotSize, title } from "./common";

export type Orientation = "vertical" | "horizontal";

export function describeBars(orientation: Orientation, input: RenderInput): string {
  const kind = orientation === "vertical" ? "Vertical bar chart" : "Horizontal bar chart";
  return describeComparison(kind, input);
}


/** Bar charts include a visible zero baseline and support positive and negative values. */
export function renderBars(orientation: Orientation, input: RenderInput, size: Size): ReactElement {
  const { points, unit, style } = input;
  const plot = plotSize(size, Boolean(style.title || style.subtitle));
  const description = describeBars(orientation, input);
  const extent = boundedExtent(points.map((point) => point.value), style.axisMin, style.axisMax, true);
  const leftGutter = orientation === "horizontal" ? 156 : 64;
  const bottomGutter = orientation === "vertical" ? 58 : 38;
  const box = {
    x: leftGutter,
    y: plot.top + 8,
    width: Math.max(1, size.width - leftGutter - 28),
    height: Math.max(1, plot.height - bottomGutter - 8),
  };
  const scaleX = (value: number) => box.x + ((value - extent.min) / (extent.max - extent.min)) * box.width;
  const scaleY = (value: number) => box.y + ((extent.max - value) / (extent.max - extent.min)) * box.height;
  const zeroX = scaleX(0);
  const zeroY = scaleY(0);
  const elements: ReactElement[] = [];

  if (orientation === "vertical") {
    const slot = points.length > 0 ? box.width / points.length : box.width;
    const barWidth = Math.min(72, slot * 0.62);
    extent.ticks.forEach((tick) => {
      const y = scaleY(tick);
      elements.push(
        <g key={`g-${tick}`}>
          <line x1={box.x} x2={box.x + box.width} y1={y} y2={y} stroke={tick === 0 ? "#9aa9bc" : style.showGridlines === false ? "transparent" : GRID} strokeWidth={tick === 0 ? 1.4 : 1} />
          <text x={box.x - 9} y={y} textAnchor="end" dominantBaseline="middle" fontFamily={FONT} fontSize={11} fill={TEXT_MUTED}>
            {formatNumber(tick, unit)}
          </text>
        </g>,
      );
    });
    points.forEach((point, index) => {
      const x = box.x + index * slot + (slot - barWidth) / 2;
      const valueY = scaleY(point.value);
      const top = Math.min(zeroY, valueY);
      const height = Math.max(1, Math.abs(zeroY - valueY));
      elements.push(
        <g key={`b-${index}`}>
          <rect x={x} y={top} width={barWidth} height={height} rx={4} fill={seriesColour(style.palette, index)}>
            <title>{`${point.label}: ${formatNumber(point.value, unit)}`}</title>
          </rect>
          {style.showValues ? (
            <text x={x + barWidth / 2} y={point.value >= 0 ? top - 7 : top + height + 14} textAnchor="middle" fontFamily={FONT} fontSize={12} fontWeight={600} fill={TEXT}>
              {formatNumber(point.value, unit)}
            </text>
          ) : null}
          <text x={x + barWidth / 2} y={box.y + box.height + 20} textAnchor="middle" fontFamily={FONT} fontSize={12} fill={TEXT}>
            <title>{point.label}</title>
            {truncate(point.label, Math.max(4, Math.floor(slot / 7)))}
          </text>
        </g>,
      );
    });
  } else {
    const slot = points.length > 0 ? box.height / points.length : box.height;
    const barHeight = Math.min(36, slot * 0.62);
    extent.ticks.forEach((tick) => {
      const x = scaleX(tick);
      elements.push(
        <g key={`g-${tick}`}>
          <line x1={x} x2={x} y1={box.y} y2={box.y + box.height} stroke={tick === 0 ? "#9aa9bc" : style.showGridlines === false ? "transparent" : GRID} strokeWidth={tick === 0 ? 1.4 : 1} />
          <text x={x} y={box.y + box.height + 20} textAnchor="middle" fontFamily={FONT} fontSize={11} fill={TEXT_MUTED}>
            {formatNumber(tick, unit)}
          </text>
        </g>,
      );
    });
    points.forEach((point, index) => {
      const y = box.y + index * slot + (slot - barHeight) / 2;
      const valueX = scaleX(point.value);
      const left = Math.min(zeroX, valueX);
      const width = Math.max(1, Math.abs(valueX - zeroX));
      elements.push(
        <g key={`b-${index}`}>
          <text x={box.x - 10} y={y + barHeight / 2} textAnchor="end" dominantBaseline="middle" fontFamily={FONT} fontSize={12} fill={TEXT}>
            <title>{point.label}</title>
            {truncate(point.label, 21)}
          </text>
          <rect x={left} y={y} width={width} height={barHeight} rx={4} fill={seriesColour(style.palette, index)}>
            <title>{`${point.label}: ${formatNumber(point.value, unit)}`}</title>
          </rect>
          {style.showValues ? (
            <text x={point.value >= 0 ? left + width + 7 : left - 7} y={y + barHeight / 2} textAnchor={point.value >= 0 ? "start" : "end"} dominantBaseline="middle" fontFamily={FONT} fontSize={12} fontWeight={600} fill={TEXT}>
              {formatNumber(point.value, unit)}
            </text>
          ) : null}
        </g>,
      );
    });
  }

  return (
    <svg xmlns="http://www.w3.org/2000/svg" width={size.width} height={size.height} viewBox={`0 0 ${size.width} ${size.height}`} role="img" aria-label={description} data-artefact={orientation === "vertical" ? "bar-vertical" : "bar-horizontal"}>
      {accessibleChildren(style.title, description)}
      <rect width={size.width} height={size.height} fill="#ffffff" />
      {title(style.title, size.width, style.subtitle)}
      {elements}
    </svg>
  );
}
