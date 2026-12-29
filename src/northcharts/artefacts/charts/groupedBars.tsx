import type { ReactElement } from "react";
import { seriesColour } from "../palettes";
import { boundedExtent, formatNumber, truncate, type Size } from "../geometry";
import type { RenderInput } from "../types";
import { FONT, GRID, TEXT, TEXT_MUTED, accessibleChildren, plotSize, title } from "./common";

type Mode = "grouped" | "stacked";
interface Cell { category: string; series: string; value: number; }

function prepare(input: RenderInput): { categories: string[]; series: string[]; cells: Cell[] } {
  const categories: string[] = [];
  const series: string[] = [];
  const values = new Map<string, { sum: number; count: number }>();
  for (const point of input.points) {
    const group = point.group ?? "Series 1";
    if (!categories.includes(point.label)) categories.push(point.label);
    if (!series.includes(group)) series.push(group);
    const key = `${point.label}\u0000${group}`;
    const current = values.get(key) ?? { sum: 0, count: 0 };
    current.sum += point.value;
    current.count += 1;
    values.set(key, current);
  }
  return {
    categories,
    series,
    cells: [...values].map(([key, value]) => {
      const [category, group] = key.split("\u0000");
      return { category, series: group, value: value.sum / value.count };
    }),
  };
}

export function describeGroupedBars(input: RenderInput, mode: Mode): string {
  const { categories, series } = prepare(input);
  const label = mode === "grouped" ? "Grouped bar chart" : "Stacked bar chart";
  return `${label} with ${categories.length} categories and ${series.length} series. Duplicate category and series combinations are averaged.`;
}

export function renderGroupedBars(input: RenderInput, size: Size, mode: Mode): ReactElement {
  const { categories, series, cells } = prepare(input);
  const { style, unit } = input;
  const plot = plotSize(size, Boolean(style.title || style.subtitle));
  const left = 62;
  const bottom = 66;
  const box = { x: left, y: plot.top + 7, width: Math.max(1, size.width - left - 28), height: Math.max(1, plot.height - bottom) };
  const valueAt = (category: string, group: string) => cells.find((cell) => cell.category === category && cell.series === group)?.value ?? 0;
  const stacks = categories.flatMap((category) => series.reduce((totals, group) => {
    const value = valueAt(category, group);
    if (value >= 0) totals.positive += value;
    else totals.negative += value;
    return totals;
  }, { positive: 0, negative: 0 })).flatMap((totals) => [totals.positive, totals.negative]);
  const extentValues = mode === "stacked" ? stacks : cells.map((cell) => cell.value);
  const extent = boundedExtent(extentValues, style.axisMin, style.axisMax, true);
  const y = (value: number) => box.y + (extent.max - value) / (extent.max - extent.min) * box.height;
  const zero = y(0);
  const slot = box.width / Math.max(1, categories.length);
  const elements: ReactElement[] = [];
  extent.ticks.forEach((tick) => {
    const yy = y(tick);
    elements.push(<g key={`tick-${tick}`}><line x1={box.x} x2={box.x + box.width} y1={yy} y2={yy} stroke={tick === 0 ? "#9aa9bc" : style.showGridlines === false ? "transparent" : GRID} strokeWidth={tick === 0 ? 1.4 : 1}/><text x={box.x - 9} y={yy} textAnchor="end" dominantBaseline="middle" fontFamily={FONT} fontSize={11} fill={TEXT_MUTED}>{formatNumber(tick, unit)}</text></g>);
  });
  categories.forEach((category, categoryIndex) => {
    const groupWidth = Math.min(slot * 0.76, 92);
    if (mode === "grouped") {
      const barWidth = Math.max(2, groupWidth / Math.max(1, series.length) - 3);
      series.forEach((group, seriesIndex) => {
        const value = valueAt(category, group);
        const xx = box.x + categoryIndex * slot + (slot - groupWidth) / 2 + seriesIndex * (barWidth + 3);
        const yy = y(value);
        const top = Math.min(zero, yy);
        const height = Math.max(1, Math.abs(zero - yy));
        elements.push(<g key={`${category}-${group}`}><rect x={xx} y={top} width={barWidth} height={height} rx={3} fill={seriesColour(style.palette, seriesIndex)}><title>{`${category} · ${group}: ${formatNumber(value, unit)}`}</title></rect>{style.showValues && barWidth > 20 ? <text x={xx + barWidth / 2} y={value >= 0 ? top - 5 : top + height + 12} textAnchor="middle" fontFamily={FONT} fontSize={10} fill={TEXT}>{formatNumber(value, unit)}</text> : null}</g>);
      });
    } else {
      let positiveRunning = 0;
      let negativeRunning = 0;
      series.forEach((group, seriesIndex) => {
        const value = valueAt(category, group);
        const running = value >= 0 ? positiveRunning : negativeRunning;
        const next = running + value;
        const firstY = y(running);
        const nextY = y(next);
        const top = Math.min(firstY, nextY);
        const height = Math.max(1, Math.abs(nextY - firstY));
        const xx = box.x + categoryIndex * slot + (slot - groupWidth) / 2;
        elements.push(<g key={`${category}-${group}`}><rect x={xx} y={top} width={groupWidth} height={height} fill={seriesColour(style.palette, seriesIndex)}><title>{`${category} · ${group}: ${formatNumber(value, unit)}`}</title></rect>{style.showValues && height > 18 ? <text x={xx + groupWidth / 2} y={top + height / 2} textAnchor="middle" dominantBaseline="middle" fontFamily={FONT} fontSize={10} fill="#ffffff">{formatNumber(value, unit)}</text> : null}</g>);
        if (value >= 0) positiveRunning = next; else negativeRunning = next;
      });
    }
    elements.push(<text key={`cat-${category}`} x={box.x + categoryIndex * slot + slot / 2} y={box.y + box.height + 20} textAnchor="middle" fontFamily={FONT} fontSize={11} fill={TEXT}><title>{category}</title>{truncate(category, Math.max(4, Math.floor(slot / 7)))}</text>);
  });
  const legendY = size.height - 14;
  const legend = style.legend ? series.slice(0, 8).map((group, index) => {
    const x = box.x + index * Math.min(145, box.width / Math.max(1, series.length));
    return <g key={group}><rect x={x} y={legendY - 8} width={9} height={9} rx={2} fill={seriesColour(style.palette, index)}/><text x={x + 14} y={legendY} fontFamily={FONT} fontSize={10} fill={TEXT_MUTED}>{truncate(group, 17)}</text></g>;
  }) : [];
  const description = describeGroupedBars(input, mode);
  return <svg xmlns="http://www.w3.org/2000/svg" width={size.width} height={size.height} viewBox={`0 0 ${size.width} ${size.height}`} role="img" aria-label={description} data-artefact={mode === "grouped" ? "bar-grouped" : "bar-stacked"}>
    {accessibleChildren(style.title, description)}<rect width={size.width} height={size.height} fill="#ffffff"/>{title(style.title, size.width, style.subtitle)}{elements}{legend}
  </svg>;
}
