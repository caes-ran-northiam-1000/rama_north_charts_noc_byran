import type { ReactElement } from "react";
import { seriesColour } from "../palettes";
import { boundedExtent, formatNumber, type Size } from "../geometry";
import type { RenderInput } from "../types";
import { FONT, GRID, TEXT_MUTED, accessibleChildren, plotSize, title } from "./common";

export function describeEcdf(input: RenderInput): string {
  return `Empirical cumulative distribution of ${input.points.length} observations. The curve shows the proportion of observations at or below each value.`;
}

export function renderEcdf(input: RenderInput, size: Size): ReactElement {
  const values = input.points.map((point) => point.value).filter(Number.isFinite).sort((a, b) => a - b);
  const extent = boundedExtent(values, input.style.axisMin, input.style.axisMax, false);
  const plot = plotSize(size, Boolean(input.style.title || input.style.subtitle));
  const box = { x: 72, y: plot.top + 8, width: Math.max(1, size.width - 104), height: Math.max(1, plot.height - 64) };
  const x = (value: number) => box.x + ((value - extent.min) / (extent.max - extent.min)) * box.width;
  const y = (share: number) => box.y + (1 - share) * box.height;
  const elements: ReactElement[] = [];
  const yTicks = [0, 0.25, 0.5, 0.75, 1];
  yTicks.forEach((tick) => {
    const yy = y(tick);
    elements.push(<g key={`y-${tick}`}><line x1={box.x} x2={box.x + box.width} y1={yy} y2={yy} stroke={input.style.showGridlines === false ? "transparent" : GRID}/><text x={box.x - 10} y={yy} textAnchor="end" dominantBaseline="middle" fontFamily={FONT} fontSize={11} fill={TEXT_MUTED}>{Math.round(tick * 100)}%</text></g>);
  });
  extent.ticks.forEach((tick) => {
    const xx = x(tick);
    elements.push(<text key={`x-${tick}`} x={xx} y={box.y + box.height + 20} textAnchor="middle" fontFamily={FONT} fontSize={10} fill={TEXT_MUTED}>{formatNumber(tick, input.unit)}</text>);
  });
  if (values.length) {
    const commands = [`M ${x(extent.min)} ${y(0)}`, `L ${x(values[0])} ${y(0)}`];
    let index = 0;
    while (index < values.length) {
      const value = values[index];
      let end = index;
      while (end + 1 < values.length && values[end + 1] === value) end += 1;
      const cumulative = (end + 1) / values.length;
      commands.push(`L ${x(value)} ${y(cumulative)}`);
      if (end + 1 < values.length) commands.push(`L ${x(values[end + 1])} ${y(cumulative)}`);
      index = end + 1;
    }
    elements.push(<path key="ecdf-line" d={commands.join(" ")} fill="none" stroke={seriesColour(input.style.palette, 0)} strokeWidth={2.8} strokeLinejoin="round"/>);
    elements.push(<path key="ecdf-area" d={`${commands.join(" ")} L ${x(values[values.length - 1])} ${y(0)} Z`} fill={seriesColour(input.style.palette, 0)} fillOpacity={0.08}/>);
  }
  const description = describeEcdf(input);
  return <svg xmlns="http://www.w3.org/2000/svg" width={size.width} height={size.height} viewBox={`0 0 ${size.width} ${size.height}`} role="img" aria-label={description} data-artefact="ecdf">{accessibleChildren(input.style.title, description)}<rect width={size.width} height={size.height} fill="#fff"/>{title(input.style.title, size.width, input.style.subtitle)}{elements}</svg>;
}
