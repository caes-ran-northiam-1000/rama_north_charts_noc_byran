import type { ReactElement } from "react";
import { formatNumber, niceExtent, truncate, type Size } from "../geometry";
import type { RenderInput } from "../types";
import { FONT, GRID, TEXT, TEXT_MUTED, accessibleChildren, plotSize, title } from "./common";

export function describeWaterfall(input: RenderInput): string {
  const ending = input.points.reduce((sum, point) => sum + point.value, 0);
  return `Waterfall chart${input.style.title ? ` "${input.style.title}"` : ""} with ${input.points.length} changes and a final cumulative value of ${formatNumber(ending, input.unit)}.`;
}

/** Each bar shows the step from the previous cumulative value to the next. */
export function renderWaterfall(input: RenderInput, size: Size): ReactElement {
  const { points, unit, style } = input;
  const plot = plotSize(size, Boolean(style.title || style.subtitle));
  let cumulative = 0;
  const steps = points.map((point) => {
    const start = cumulative;
    cumulative += point.value;
    return { ...point, start, end: cumulative };
  });
  const extent = niceExtent([0, ...steps.flatMap((step) => [step.start, step.end])]);
  const box = { x: 62, y: plot.top + 10, width: size.width - 86, height: Math.max(1, plot.height - 64) };
  const scaleY = (value: number) => box.y + ((extent.max - value) / (extent.max - extent.min)) * box.height;
  const slot = box.width / Math.max(steps.length, 1);
  const barWidth = Math.min(64, slot * 0.62);
  const green = "#15966a";
  const red = "#d65b67";
  const zeroY = scaleY(0);

  return (
    <svg xmlns="http://www.w3.org/2000/svg" width={size.width} height={size.height} viewBox={`0 0 ${size.width} ${size.height}`} role="img" aria-label={describeWaterfall(input)} data-artefact="waterfall">
      {accessibleChildren(style.title, describeWaterfall(input))}
      <rect width={size.width} height={size.height} fill="#ffffff" />
      {title(style.title, size.width, style.subtitle)}
      {extent.ticks.map((tick) => {
        const y = scaleY(tick);
        return (
          <g key={`tick-${tick}`}>
            <line x1={box.x} x2={box.x + box.width} y1={y} y2={y} stroke={tick === 0 ? "#9aa9bc" : GRID} strokeWidth={tick === 0 ? 1.4 : 1} />
            <text x={box.x - 9} y={y} textAnchor="end" dominantBaseline="middle" fontFamily={FONT} fontSize={11} fill={TEXT_MUTED}>{formatNumber(tick, unit)}</text>
          </g>
        );
      })}
      {steps.map((step, index) => {
        const x = box.x + index * slot + (slot - barWidth) / 2;
        const top = Math.min(scaleY(step.start), scaleY(step.end));
        const height = Math.max(1, Math.abs(scaleY(step.start) - scaleY(step.end)));
        const colour = step.value >= 0 ? green : red;
        const labelY = step.value >= 0 ? top - 7 : top + height + 14;
        const connectorY = scaleY(step.end);
        return (
          <g key={`step-${index}`}>
            {index < steps.length - 1 ? <line x1={x + barWidth} x2={box.x + (index + 1) * slot + (slot - barWidth) / 2} y1={connectorY} y2={connectorY} stroke="#9aa9bc" strokeDasharray="3 3" /> : null}
            <rect x={x} y={top} width={barWidth} height={height} rx={3} fill={colour}>
              <title>{`${step.label}: ${formatNumber(step.value, unit)}; cumulative ${formatNumber(step.end, unit)}`}</title>
            </rect>
            {style.showValues ? <text x={x + barWidth / 2} y={labelY} textAnchor="middle" fontFamily={FONT} fontSize={11} fontWeight={600} fill={TEXT}>{formatNumber(step.value, unit)}</text> : null}
            <text x={x + barWidth / 2} y={box.y + box.height + 21} textAnchor="middle" fontFamily={FONT} fontSize={11} fill={TEXT}><title>{step.label}</title>{truncate(step.label, Math.max(4, Math.floor(slot / 7)))}</text>
          </g>
        );
      })}
      <text x={box.x + box.width} y={box.y - 2} textAnchor="end" fontFamily={FONT} fontSize={10} fill={TEXT_MUTED}>Ending balance: {formatNumber(cumulative, unit)}</text>
      <line x1={box.x} x2={box.x + box.width} y1={zeroY} y2={zeroY} stroke="#9aa9bc" strokeWidth={1.4} />
    </svg>
  );
}
