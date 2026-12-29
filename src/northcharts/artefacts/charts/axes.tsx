import type { ReactElement } from "react";
import { formatSmart, type Size } from "../geometry";
import type { AxisInfo } from "../types";
import { FONT, GRID, HEADER_HEIGHT, TEXT, TEXT_MUTED } from "./common";

export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Plot rectangle inside the SVG, leaving room for the title and axis labels. */
export function frame(
  size: Size,
  hasTitle: boolean,
  margin: { left?: number; right?: number; bottom?: number; top?: number } = {},
): Box {
  const top = (hasTitle ? HEADER_HEIGHT : 12) + (margin.top ?? 8);
  const left = margin.left ?? 62;
  const right = margin.right ?? 24;
  const bottom = margin.bottom ?? 56;
  return {
    x: left,
    y: top,
    width: Math.max(1, size.width - left - right),
    height: Math.max(1, size.height - top - bottom),
  };
}

/** Maps a data range onto a pixel range. The range must satisfy min < max. */
export function linear(min: number, max: number, from: number, to: number): (value: number) => number {
  const span = max - min || 1;
  return (value) => from + ((value - min) / span) * (to - from);
}

export function axisLabel(info: AxisInfo | undefined, fallback = ""): string {
  if (!info) return fallback;
  return info.unit ? `${info.name} (${info.unit})` : info.name;
}

/** Horizontal gridlines with value labels on the left. A zero line is drawn heavier. */
export function yGrid(box: Box, ticks: readonly number[], scaleY: (v: number) => number, keyPrefix = "yg"): ReactElement[] {
  return ticks.map((tick) => {
    const y = scaleY(tick);
    return (
      <g key={`${keyPrefix}-${tick}`}>
        <line x1={box.x} x2={box.x + box.width} y1={y} y2={y} stroke={tick === 0 ? "#9aa9bc" : GRID} strokeWidth={tick === 0 ? 1.4 : 1} />
        <text x={box.x - 9} y={y} textAnchor="end" dominantBaseline="middle" fontFamily={FONT} fontSize={11} fill={TEXT_MUTED}>
          {formatSmart(tick)}
        </text>
      </g>
    );
  });
}

/** Vertical gridlines with value labels underneath. */
export function xGrid(box: Box, ticks: readonly number[], scaleX: (v: number) => number, keyPrefix = "xg"): ReactElement[] {
  return ticks.map((tick) => {
    const x = scaleX(tick);
    return (
      <g key={`${keyPrefix}-${tick}`}>
        <line x1={x} x2={x} y1={box.y} y2={box.y + box.height} stroke={tick === 0 ? "#9aa9bc" : GRID} strokeWidth={tick === 0 ? 1.4 : 1} />
        <text x={x} y={box.y + box.height + 16} textAnchor="middle" fontFamily={FONT} fontSize={11} fill={TEXT_MUTED}>
          {formatSmart(tick)}
        </text>
      </g>
    );
  });
}

/** Axis titles: x centred under the plot, y rotated along the left edge. */
export function axisTitles(box: Box, _size: Size, xTitle: string, yTitle: string): ReactElement[] {
  const out: ReactElement[] = [];
  if (xTitle) {
    out.push(
      <text key="xt" x={box.x + box.width / 2} y={box.y + box.height + 38} textAnchor="middle" fontFamily={FONT} fontSize={12} fontWeight={600} fill={TEXT}>
        {xTitle}
      </text>,
    );
  }
  if (yTitle) {
    const cy = box.y + box.height / 2;
    out.push(
      <text key="yt" x={14} y={cy} textAnchor="middle" transform={`rotate(-90 14 ${cy})`} fontFamily={FONT} fontSize={12} fontWeight={600} fill={TEXT}>
        {yTitle}
      </text>,
    );
  }
  return out;
}

export interface LegendItem {
  label: string;
  colour: string;
  shape: "dot" | "bar" | "tick" | "line";
}

/** Centred single-row legend. Shapes differ as well as colours, so meaning survives greyscale. */
export function legendRow(items: readonly LegendItem[], centreX: number, y: number): ReactElement[] {
  const widths = items.map((item) => 22 + item.label.length * 6.4 + 16);
  const total = widths.reduce((s, w) => s + w, 0);
  let cursor = centreX - total / 2;
  return items.map((item, index) => {
    const x = cursor;
    cursor += widths[index];
    const mark =
      item.shape === "dot" ? <circle cx={x + 6} cy={y} r={5} fill={item.colour} /> :
      item.shape === "bar" ? <rect x={x} y={y - 4} width={14} height={8} fill={item.colour} rx={2} /> :
      item.shape === "tick" ? <rect x={x + 5} y={y - 8} width={3} height={16} fill={item.colour} /> :
      <line x1={x} x2={x + 14} y1={y} y2={y} stroke={item.colour} strokeWidth={2.5} />;
    return (
      <g key={`lg-${index}`}>
        {mark}
        <text x={x + 20} y={y} dominantBaseline="middle" fontFamily={FONT} fontSize={12} fill={TEXT_MUTED}>
          {item.label}
        </text>
      </g>
    );
  });
}

/** Vertical layout for one-row-per-item charts. Row height shrinks to fit, but never below 12px. */
export function rowLayout(box: Box, count: number, maxRow = 46): { rowHeight: number; centre: (index: number) => number } {
  const rowHeight = Math.max(12, Math.min(maxRow, count > 0 ? box.height / count : box.height));
  return { rowHeight, centre: (index) => box.y + rowHeight * index + rowHeight / 2 };
}

export function emptyNote(size: Size, text: string): ReactElement {
  return (
    <text key="empty" x={size.width / 2} y={size.height / 2} textAnchor="middle" fontFamily={FONT} fontSize={14} fill={TEXT_MUTED}>
      {text}
    </text>
  );
}
