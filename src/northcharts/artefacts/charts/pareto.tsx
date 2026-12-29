import type { ReactElement } from "react";
import { seriesColour } from "../palettes";
import { formatSmart, niceExtent, truncate, type Size } from "../geometry";
import type { RenderInput } from "../types";
import { FONT, TEXT, TEXT_MUTED, accessibleChildren, title } from "./common";
import { axisLabel, emptyNote, frame, linear, yGrid } from "./axes";

interface Item {
  label: string;
  value: number;
  cumulative: number;
}

/** Largest first, with the running share of the total as a percentage. */
export function paretoItems(input: RenderInput): Item[] {
  const sorted = [...input.points].sort((a, b) => b.value - a.value);
  const total = sorted.reduce((s, p) => s + p.value, 0);
  let running = 0;
  return sorted.map((p) => {
    running += p.value;
    return { label: p.label, value: p.value, cumulative: total > 0 ? (running / total) * 100 : 0 };
  });
}

export function describePareto(input: RenderInput): string {
  const items = paretoItems(input);
  const heading = input.style.title ? `Pareto chart "${input.style.title}"` : "Pareto chart";
  if (items.length === 0) return `${heading} with no data.`;
  const reach = items.findIndex((i) => i.cumulative >= 80) + 1;
  return `${heading} of ${items.length} items sorted from largest to smallest. The top ${reach} account for ${Math.round(items[reach - 1].cumulative)}% of the total.`;
}

export function renderPareto(input: RenderInput, size: Size): ReactElement {
  const { style, axes } = input;
  const description = describePareto(input);
  const items = paretoItems(input);
  const box = frame(size, Boolean(style.title || style.subtitle), { left: 66, right: 60, bottom: 66 });
  const elements: ReactElement[] = [];

  if (items.length === 0) {
    elements.push(emptyNote(size, "Nothing to plot yet."));
  } else {
    const extent = niceExtent([Math.max(...items.map((i) => i.value))]);
    const sy = linear(extent.min, extent.max, box.y + box.height, box.y);
    const sp = linear(0, 100, box.y + box.height, box.y);
    const slot = box.width / items.length;
    const barW = Math.min(64, slot * 0.66);
    elements.push(...yGrid(box, extent.ticks, sy));
    const barColour = seriesColour(style.palette, 0);
    const lineColour = seriesColour(style.palette, 2);

    [0, 20, 40, 60, 80, 100].forEach((t) => {
      elements.push(
        <text key={`rp-${t}`} x={box.x + box.width + 8} y={sp(t)} dominantBaseline="middle" fontFamily={FONT} fontSize={11} fill={TEXT_MUTED}>{`${t}%`}</text>,
      );
    });
    elements.push(
      <line key="p80" x1={box.x} x2={box.x + box.width} y1={sp(80)} y2={sp(80)} stroke={lineColour} strokeWidth={1} strokeDasharray="4 4" opacity={0.7} />,
      <text key="yt" x={14} y={box.y + box.height / 2} textAnchor="middle" transform={`rotate(-90 14 ${box.y + box.height / 2})`} fontFamily={FONT} fontSize={12} fontWeight={600} fill={TEXT}>
        {axisLabel(axes?.measure)}
      </text>,
    );

    const path: string[] = [];
    items.forEach((item, i) => {
      const cx = box.x + slot * i + slot / 2;
      const top = sy(item.value);
      path.push(`${i === 0 ? "M" : "L"} ${cx.toFixed(2)} ${sp(item.cumulative).toFixed(2)}`);
      elements.push(
        <g key={`b-${i}`}>
          <rect x={cx - barW / 2} y={top} width={barW} height={Math.max(1, sy(0) - top)} fill={barColour} rx={3}>
            <title>{`${item.label}: ${formatSmart(item.value, input.unit)}, cumulative ${Math.round(item.cumulative)}%`}</title>
          </rect>
          <text x={cx} y={box.y + box.height + 16} textAnchor="middle" fontFamily={FONT} fontSize={11} fill={TEXT_MUTED}>
            {truncate(item.label, Math.max(4, Math.floor(slot / 6.4)))}
          </text>
        </g>,
      );
    });
    elements.push(<path key="cum" d={path.join(" ")} fill="none" stroke={lineColour} strokeWidth={2.2} />);
    items.forEach((item, i) => {
      const cx = box.x + slot * i + slot / 2;
      elements.push(<circle key={`cd-${i}`} cx={cx} cy={sp(item.cumulative)} r={3.6} fill={lineColour} stroke="#ffffff" strokeWidth={1} />);
      if (style.showValues && items.length <= 12) {
        elements.push(
          <text key={`cl-${i}`} x={cx} y={sp(item.cumulative) - 9} textAnchor="middle" fontFamily={FONT} fontSize={10} fill={TEXT}>{`${Math.round(item.cumulative)}%`}</text>,
        );
      }
    });
    elements.push(
      <text key="cap" x={box.x + box.width / 2} y={box.y + box.height + 40} textAnchor="middle" fontFamily={FONT} fontSize={11} fill={TEXT_MUTED}>
        Bars: values, largest first. Line: cumulative share of total. Dashed: 80%.
      </text>,
    );
  }

  return (
    <svg xmlns="http://www.w3.org/2000/svg" width={size.width} height={size.height} viewBox={`0 0 ${size.width} ${size.height}`} role="img" aria-label={description} data-artefact="pareto">
      {accessibleChildren(style.title, description)}
      {title(style.title, size.width, style.subtitle)}
      {elements}
    </svg>
  );
}
