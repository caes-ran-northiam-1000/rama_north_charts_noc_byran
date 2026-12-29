import type { ReactElement } from "react";
import { formatNumber, type Size } from "../geometry";
import type { RenderInput } from "../types";

export const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif';
export const HEADER_HEIGHT = 44;
export const TEXT_MUTED = "#5b6470";
export const TEXT = "#1b1f24";
export const GRID = "#e4e7ec";

/** Title row shared by every chart. Empty titles are omitted rather than drawn blank. */
export function title(text: string, width: number): ReactElement | null {
  if (!text.trim()) return null;
  return (
    <text x={width / 2} y={28} textAnchor="middle" fontFamily={FONT} fontSize={18} fontWeight={600} fill={TEXT}>
      {text}
    </text>
  );
}

/** Accessible name and description embedded in every SVG, so exports keep them. */
export function accessibleChildren(text: string, description: string): ReactElement[] {
  return [
    <title key="t">{text || "Chart"}</title>,
    <desc key="d">{description}</desc>,
  ];
}

export function valueLabel(value: number, unit: string): string {
  return formatNumber(value, unit);
}

/** Sentence used as the text alternative: the largest item and the spread. */
export function describeComparison(kind: string, input: RenderInput): string {
  const { points, unit, style } = input;
  if (points.length === 0) return `${kind} with no data.`;
  const total = points.reduce((sum, p) => sum + p.value, 0);
  const largest = points.reduce((best, p) => (p.value > best.value ? p : best), points[0]);
  const heading = style.title ? `${kind} "${style.title}"` : kind;
  const shareText =
    unit === "%" || total === 0 ? "" : ` out of ${formatNumber(total, unit)} in total`;
  return `${heading} with ${points.length} items. Largest: ${largest.label}, ${formatNumber(largest.value, unit)}${shareText}.`;
}

export function plotSize(size: Size, hasTitle: boolean): { top: number; width: number; height: number } {
  const top = hasTitle ? HEADER_HEIGHT : 12;
  return { top, width: size.width, height: Math.max(0, size.height - top - 12) };
}
