import type { ReactElement } from "react";
import { seriesColour } from "../palettes";
import { formatSmart, histogramBins, niceStep, type Size } from "../geometry";
import type { RenderInput } from "../types";
import { FONT, GRID, TEXT, TEXT_MUTED, accessibleChildren, plotSize, title } from "./common";
import { axisLabel, axisTitles } from "./axes";

/** Describes the spread of the values, not the category labels. */
export function describeHistogram(input: RenderInput): string {
  const values = input.points.map((p) => p.value).filter(Number.isFinite);
  const heading = input.style.title ? `Histogram "${input.style.title}"` : "Histogram";
  if (values.length === 0) return `${heading} with no data.`;
  const bins = histogramBins(values);
  const peak = bins.reduce((best, b) => (b.count > best.count ? b : best), bins[0]);
  const lo = Math.min(...values);
  const hi = Math.max(...values);
  return `${heading} of ${values.length} values from ${formatSmart(lo, input.unit)} to ${formatSmart(hi, input.unit)} in ${bins.length} bins. Most common range: ${formatSmart(peak.start, input.unit)} to ${formatSmart(peak.end, input.unit)} with ${peak.count} values.`;
}

/** Bins the measure values and draws counts as adjacent bars with a zero baseline. */
export function renderHistogram(input: RenderInput, size: Size): ReactElement {
  const { unit, style, axes } = input;
  const plot = plotSize(size, Boolean(style.title || style.subtitle));
  const description = describeHistogram(input);
  const bins = histogramBins(input.points.map((p) => p.value));
  const maxCount = Math.max(1, ...bins.map((b) => b.count));
  // Counts are whole numbers, so ticks step in whole numbers too.
  const step = Math.max(1, Math.ceil(niceStep(maxCount, 4)));
  const topTick = Math.ceil(maxCount / step) * step;
  const extent = { min: 0, max: topTick, ticks: Array.from({ length: topTick / step + 1 }, (_, i) => i * step) };
  const leftGutter = 56;
  const bottomGutter = 66;
  const box = {
    x: leftGutter,
    y: plot.top + 8,
    width: Math.max(1, size.width - leftGutter - 24),
    height: Math.max(1, plot.height - bottomGutter - 8),
  };
  const scaleY = (count: number) => box.y + ((extent.max - count) / (extent.max - extent.min)) * box.height;
  const slot = bins.length > 0 ? box.width / bins.length : box.width;
  const elements: ReactElement[] = [];

  extent.ticks.forEach((tick) => {
    const y = scaleY(tick);
    elements.push(
      <g key={`g-${tick}`}>
        <line x1={box.x} x2={box.x + box.width} y1={y} y2={y} stroke={tick === 0 ? "#9aa9bc" : GRID} strokeWidth={tick === 0 ? 1.4 : 1} />
        <text x={box.x - 9} y={y} textAnchor="end" dominantBaseline="middle" fontFamily={FONT} fontSize={11} fill={TEXT_MUTED}>
          {formatSmart(tick)}
        </text>
      </g>,
    );
  });

  bins.forEach((bin, index) => {
    const x = box.x + index * slot;
    const y = scaleY(bin.count);
    const h = Math.max(0, scaleY(0) - y);
    const range = `${formatSmart(bin.start, unit)} to ${formatSmart(bin.end, unit)}: ${bin.count}`;
    elements.push(
      <g key={`b-${index}`}>
        <rect x={x + 1} y={y} width={Math.max(1, slot - 2)} height={h} fill={seriesColour(style.palette, 0)} stroke="#ffffff" strokeWidth={0.5}>
          <title>{range}</title>
        </rect>
        {style.showValues && bin.count > 0 ? (
          <text x={x + slot / 2} y={y - 6} textAnchor="middle" fontFamily={FONT} fontSize={11} fontWeight={600} fill={TEXT}>
            {bin.count}
          </text>
        ) : null}
      </g>,
    );
  });

  if (bins.length > 0) {
    const labelIdx = bins.length <= 8 ? bins.map((_, i) => i) : [0, Math.floor(bins.length / 2)];
    labelIdx.forEach((i) => {
      elements.push(
        <text key={`x-${i}`} x={box.x + i * slot} y={box.y + box.height + 16} textAnchor="start" fontFamily={FONT} fontSize={10} fill={TEXT_MUTED}>
          {formatSmart(bins[i].start)}
        </text>,
      );
    });
  }

  if (bins.length > 0) {
    elements.push(
      <text key="x-end" x={box.x + box.width} y={box.y + box.height + 16} textAnchor="end" fontFamily={FONT} fontSize={10} fill={TEXT_MUTED}>
        {formatSmart(bins[bins.length - 1].end)}
      </text>,
      ...axisTitles(box, size, axisLabel(axes?.measure, "Value"), "Count"),
    );
  }

  return (
    <svg xmlns="http://www.w3.org/2000/svg" width={size.width} height={size.height} viewBox={`0 0 ${size.width} ${size.height}`} role="img" aria-label={description} data-artefact="histogram">
      {accessibleChildren(style.title, description)}
      {title(style.title, size.width, style.subtitle)}
      {elements}
    </svg>
  );
}
