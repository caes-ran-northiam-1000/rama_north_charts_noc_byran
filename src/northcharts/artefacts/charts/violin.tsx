import type { ReactElement } from "react";
import { seriesColour } from "../palettes";
import { boundedExtent, formatNumber, truncate, type Size } from "../geometry";
import { quantileSorted } from "../stats";
import type { RenderInput } from "../types";
import { FONT, GRID, TEXT, TEXT_MUTED, accessibleChildren, plotSize, title } from "./common";

interface Distribution { label: string; values: number[]; }
function distributions(input: RenderInput): Distribution[] {
  const groups = new Map<string, number[]>();
  for (const point of input.points) {
    const list = groups.get(point.label) ?? [];
    list.push(point.value);
    groups.set(point.label, list);
  }
  return [...groups].map(([label, values]) => ({ label, values: values.sort((a, b) => a - b) }));
}
function density(values: readonly number[], at: number, bandwidth: number): number {
  const scale = 1 / (values.length * bandwidth * Math.sqrt(2 * Math.PI));
  return values.reduce((sum, value) => sum + Math.exp(-0.5 * ((at - value) / bandwidth) ** 2), 0) * scale;
}

export function describeViolin(input: RenderInput): string {
  const groups = distributions(input);
  return `Violin plot showing the distribution of ${input.axes?.measure?.name ?? "values"} across ${groups.length} groups. Each shape estimates the distribution density; the centre marker shows the median.`;
}

export function renderViolin(input: RenderInput, size: Size): ReactElement {
  const { style, unit } = input;
  const groups = distributions(input);
  const all = groups.flatMap((group) => group.values);
  const extent = boundedExtent(all, style.axisMin, style.axisMax, false);
  const plot = plotSize(size, Boolean(style.title || style.subtitle));
  const box = { x: 64, y: plot.top + 8, width: Math.max(1, size.width - 92), height: Math.max(1, plot.height - 68) };
  const y = (value: number) => box.y + ((extent.max - value) / (extent.max - extent.min)) * box.height;
  const xSlot = box.width / Math.max(1, groups.length);
  const elements: ReactElement[] = [];
  extent.ticks.forEach((tick) => {
    const yy = y(tick);
    elements.push(<g key={`tick-${tick}`}><line x1={box.x} x2={box.x + box.width} y1={yy} y2={yy} stroke={style.showGridlines === false ? "transparent" : GRID}/><text x={box.x - 9} y={yy} textAnchor="end" dominantBaseline="middle" fontFamily={FONT} fontSize={11} fill={TEXT_MUTED}>{formatNumber(tick, unit)}</text></g>);
  });
  groups.forEach((group, index) => {
    const min = group.values[0]; const max = group.values[group.values.length - 1];
    const q1 = quantileSorted(group.values, 0.25); const median = quantileSorted(group.values, 0.5); const q3 = quantileSorted(group.values, 0.75);
    const mean = group.values.reduce((sum, value) => sum + value, 0) / group.values.length;
    const variance = group.values.reduce((sum, value) => sum + (value - mean) ** 2, 0) / Math.max(1, group.values.length - 1);
    const sd = Math.sqrt(variance);
    const bandwidth = Math.max((max - min) / 100, 1.06 * (sd || (max - min) / 4 || 1) * Math.pow(group.values.length, -0.2));
    const samples = Array.from({ length: 48 }, (_, sample) => min + ((max - min) || 1) * sample / 47);
    const densities = samples.map((sample) => density(group.values, sample, bandwidth));
    const peak = Math.max(...densities, 1e-9);
    const halfWidth = Math.min(0.38 * xSlot, 38);
    const centreX = box.x + index * xSlot + xSlot / 2;
    const left = samples.map((value, i) => `${i === 0 ? "M" : "L"} ${(centreX - densities[i] / peak * halfWidth).toFixed(2)} ${y(value).toFixed(2)}`);
    const right = [...samples].reverse().map((value, reverseIndex) => {
      const i = samples.length - 1 - reverseIndex;
      return `L ${(centreX + densities[i] / peak * halfWidth).toFixed(2)} ${y(value).toFixed(2)}`;
    });
    const path = [...left, ...right, "Z"].join(" ");
    elements.push(<g key={group.label}><path d={path} fill={seriesColour(style.palette, index)} fillOpacity={0.28} stroke={seriesColour(style.palette, index)} strokeWidth={1.6}><title>{`${group.label}: n=${group.values.length}, median=${formatNumber(median, unit)}`}</title></path><line x1={centreX} x2={centreX} y1={y(min)} y2={y(max)} stroke={seriesColour(style.palette, index)} strokeWidth={1.2}/><line x1={centreX - 7} x2={centreX + 7} y1={y(q1)} y2={y(q1)} stroke={TEXT} strokeWidth={2}/><line x1={centreX - 7} x2={centreX + 7} y1={y(q3)} y2={y(q3)} stroke={TEXT} strokeWidth={2}/><circle cx={centreX} cy={y(median)} r={3.2} fill={TEXT}/>{style.showValues ? <text x={centreX} y={y(median) - 9} textAnchor="middle" fontFamily={FONT} fontSize={10} fill={TEXT}>{formatNumber(median, unit)}</text> : null}<text x={centreX} y={box.y + box.height + 19} textAnchor="middle" fontFamily={FONT} fontSize={10} fill={TEXT}><title>{group.label}</title>{truncate(group.label, Math.max(4, Math.floor(xSlot / 7)))}</text></g>);
  });
  const description = describeViolin(input);
  return <svg xmlns="http://www.w3.org/2000/svg" width={size.width} height={size.height} viewBox={`0 0 ${size.width} ${size.height}`} role="img" aria-label={description} data-artefact="violin">{accessibleChildren(style.title, description)}<rect width={size.width} height={size.height} fill="#fff"/>{title(style.title, size.width, style.subtitle)}{elements}</svg>;
}
