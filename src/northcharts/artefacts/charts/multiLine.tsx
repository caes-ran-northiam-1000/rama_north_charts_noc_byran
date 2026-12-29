import type { ReactElement } from "react";
import { seriesColour } from "../palettes";
import { boundedExtent, formatNumber, truncate, type Size } from "../geometry";
import type { RenderInput } from "../types";
import { FONT, GRID, TEXT, TEXT_MUTED, accessibleChildren, plotSize, title } from "./common";

export function describeMultiLine(input: RenderInput): string {
  const groups = [...new Set(input.points.map((point) => point.group ?? "Series 1"))];
  const categories = [...new Set(input.points.map((point) => point.label))];
  return `Multi-series line chart with ${groups.length} series across ${categories.length} categories.`;
}

export function renderMultiLine(input: RenderInput, size: Size): ReactElement {
  const { points, style, unit } = input;
  const categories = [...new Set(points.map((point) => point.label))];
  const groups = [...new Set(points.map((point) => point.group ?? "Series 1"))];
  const values = new Map<string, number[]>();
  groups.forEach((group) => {
    const byCategory = new Map<string, number[]>();
    points.filter((point) => (point.group ?? "Series 1") === group).forEach((point) => {
      const list = byCategory.get(point.label) ?? [];
      list.push(point.value);
      byCategory.set(point.label, list);
    });
    values.set(group, categories.map((category) => {
      const list = byCategory.get(category);
      return list?.length ? list.reduce((sum, value) => sum + value, 0) / list.length : NaN;
    }));
  });
  const extent = boundedExtent(points.map((point) => point.value), style.axisMin, style.axisMax, true);
  const plot = plotSize(size, Boolean(style.title || style.subtitle));
  const box = { x: 62, y: plot.top + 8, width: Math.max(1, size.width - 90), height: Math.max(1, plot.height - 76) };
  const x = (index: number) => box.x + (categories.length > 1 ? index / (categories.length - 1) : 0.5) * box.width;
  const y = (value: number) => box.y + ((extent.max - value) / (extent.max - extent.min)) * box.height;
  const elements: ReactElement[] = [];
  extent.ticks.forEach((tick) => {
    const yy = y(tick);
    elements.push(<g key={`tick-${tick}`}><line x1={box.x} x2={box.x + box.width} y1={yy} y2={yy} stroke={tick === 0 ? "#9aa9bc" : style.showGridlines === false ? "transparent" : GRID}/><text x={box.x - 9} y={yy} textAnchor="end" dominantBaseline="middle" fontFamily={FONT} fontSize={11} fill={TEXT_MUTED}>{formatNumber(tick, unit)}</text></g>);
  });
  groups.forEach((group, groupIndex) => {
    const series = values.get(group) ?? [];
    let segment: string[] = [];
    const paths: string[] = [];
    series.forEach((value, index) => {
      if (!Number.isFinite(value)) { if (segment.length) paths.push(segment.join(" ")); segment = []; return; }
      segment.push(`${segment.length ? "L" : "M"} ${x(index).toFixed(2)} ${y(value).toFixed(2)}`);
    });
    if (segment.length) paths.push(segment.join(" "));
    paths.forEach((path, pathIndex) => elements.push(<path key={`${group}-path-${pathIndex}`} d={path} fill="none" stroke={seriesColour(style.palette, groupIndex)} strokeWidth={2.6} strokeLinejoin="round" strokeLinecap="round"/>));
    series.forEach((value, index) => {
      if (!Number.isFinite(value)) return;
      elements.push(<g key={`${group}-point-${index}`}><circle cx={x(index)} cy={y(value)} r={3.8} fill="#fff" stroke={seriesColour(style.palette, groupIndex)} strokeWidth={2}><title>{`${group} · ${categories[index]}: ${formatNumber(value, unit)}`}</title></circle>{style.showValues && groups.length === 1 ? <text x={x(index)} y={y(value) - 9} textAnchor="middle" fontFamily={FONT} fontSize={10} fill={TEXT}>{formatNumber(value, unit)}</text> : null}</g>);
    });
  });
  const stride = Math.max(1, Math.ceil(categories.length / 12));
  categories.forEach((category, index) => {
    if (index % stride !== 0 && index !== categories.length - 1) return;
    elements.push(<text key={`cat-${category}`} x={x(index)} y={box.y + box.height + 19} textAnchor="middle" fontFamily={FONT} fontSize={10} fill={TEXT}><title>{category}</title>{truncate(category, 12)}</text>);
  });
  const legend = style.legend ? groups.slice(0, 8).map((group, index) => {
    const itemWidth = Math.min(145, box.width / Math.max(1, groups.length));
    const lx = box.x + index * itemWidth;
    const ly = size.height - 12;
    return <g key={group}><line x1={lx} x2={lx + 13} y1={ly - 3} y2={ly - 3} stroke={seriesColour(style.palette, index)} strokeWidth={3}/><text x={lx + 18} y={ly} fontFamily={FONT} fontSize={10} fill={TEXT_MUTED}>{truncate(group, 16)}</text></g>;
  }) : [];
  const description = describeMultiLine(input);
  return <svg xmlns="http://www.w3.org/2000/svg" width={size.width} height={size.height} viewBox={`0 0 ${size.width} ${size.height}`} role="img" aria-label={description} data-artefact="line-multi">{accessibleChildren(style.title, description)}<rect width={size.width} height={size.height} fill="#fff"/>{title(style.title, size.width, style.subtitle)}{elements}{legend}</svg>;
}
