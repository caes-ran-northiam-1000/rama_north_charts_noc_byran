/** Pure geometry helpers. No DOM access, so every function is deterministic and testable. */

export interface Size {
  width: number;
  height: number;
}

export interface Point2D {
  x: number;
  y: number;
}

const numberFormat = new Intl.NumberFormat("en-US", { maximumFractionDigits: 1 });

/** Fixed locale keeps exports identical across machines. */
export function formatNumber(value: number, unit?: string): string {
  const text = numberFormat.format(value);
  if (!unit) return text;
  return unit === "%" ? `${text}%` : `${text} ${unit}`;
}

/** Share of the whole, as a percentage with one decimal at most. */
export function share(value: number, total: number): number {
  return total === 0 ? 0 : (value / total) * 100;
}

/**
 * Point on a circle. Angle 0 is 12 o'clock and increases clockwise,
 * which matches how people read pie charts.
 */
export function polar(cx: number, cy: number, radius: number, angle: number): Point2D {
  const theta = angle - Math.PI / 2;
  return { x: cx + radius * Math.cos(theta), y: cy + radius * Math.sin(theta) };
}

/**
 * SVG path for an annular sector. innerRadius 0 gives a plain pie slice.
 * Angles are in radians and must satisfy end > start.
 */
export function sectorPath(
  cx: number,
  cy: number,
  outerRadius: number,
  innerRadius: number,
  startAngle: number,
  endAngle: number,
): string {
  const sweep = endAngle - startAngle;
  const largeArc = sweep > Math.PI ? 1 : 0;
  const outerStart = polar(cx, cy, outerRadius, startAngle);
  const outerEnd = polar(cx, cy, outerRadius, endAngle);
  const f = (n: number) => n.toFixed(3);

  if (innerRadius <= 0) {
    return [
      `M ${f(cx)} ${f(cy)}`,
      `L ${f(outerStart.x)} ${f(outerStart.y)}`,
      `A ${f(outerRadius)} ${f(outerRadius)} 0 ${largeArc} 1 ${f(outerEnd.x)} ${f(outerEnd.y)}`,
      "Z",
    ].join(" ");
  }

  const innerEnd = polar(cx, cy, innerRadius, endAngle);
  const innerStart = polar(cx, cy, innerRadius, startAngle);
  return [
    `M ${f(outerStart.x)} ${f(outerStart.y)}`,
    `A ${f(outerRadius)} ${f(outerRadius)} 0 ${largeArc} 1 ${f(outerEnd.x)} ${f(outerEnd.y)}`,
    `L ${f(innerEnd.x)} ${f(innerEnd.y)}`,
    `A ${f(innerRadius)} ${f(innerRadius)} 0 ${largeArc} 0 ${f(innerStart.x)} ${f(innerStart.y)}`,
    "Z",
  ].join(" ");
}

/**
 * A round upper bound for axis scales, so the tallest bar does not touch the top.
 * Returns a value of the form 1, 2, 2.5, 5 or 10 times a power of ten.
 */
export function niceCeiling(value: number): number {
  if (value <= 0) return 1;
  const exponent = Math.floor(Math.log10(value));
  const base = 10 ** exponent;
  const fraction = value / base;
  const step = fraction <= 1 ? 1 : fraction <= 2 ? 2 : fraction <= 2.5 ? 2.5 : fraction <= 5 ? 5 : 10;
  return step * base;
}

/** Evenly spaced tick values from 0 to max, inclusive. */
export function ticks(max: number, count: number): number[] {
  return Array.from({ length: count + 1 }, (_, i) => (max / count) * i);
}

/** A readable zero-inclusive extent for charts that may contain negative values. */
export function niceExtent(values: readonly number[], count = 4): { min: number; max: number; ticks: number[] } {
  const minValue = Math.min(0, ...values);
  const maxValue = Math.max(0, ...values);
  const bound = niceCeiling(Math.max(Math.abs(minValue), Math.abs(maxValue)));
  const min = minValue < 0 ? -bound : 0;
  const max = maxValue > 0 ? bound : 0;
  const safeMax = min === 0 && max === 0 ? 1 : max;
  const safeMin = min === 0 && max === 0 ? 0 : min;
  return {
    min: safeMin,
    max: safeMax,
    ticks: Array.from({ length: count + 1 }, (_, index) => safeMin + ((safeMax - safeMin) / count) * index),
  };
}

export function truncate(text: string, maxLength: number): string {
  return text.length <= maxLength ? text : `${text.slice(0, Math.max(1, maxLength - 1))}…`;
}

export interface Bin {
  start: number;
  end: number;
  count: number;
}

/**
 * Equal-width histogram bins using Sturges' rule when no count is given.
 * Non-finite values are ignored. Every bin is half-open [start, end) except
 * the last, which includes its upper edge so the maximum is always counted.
 */
export function histogramBins(values: readonly number[], binCount?: number): Bin[] {
  const finite = values.filter((v) => Number.isFinite(v));
  if (finite.length === 0) return [];
  const lo = Math.min(...finite);
  const hi = Math.max(...finite);
  const count = Math.max(
    1,
    Math.min(30, binCount ?? Math.ceil(Math.log2(finite.length) + 1)),
  );
  if (lo === hi) return [{ start: lo, end: hi, count: finite.length }];
  const width = (hi - lo) / count;
  const bins: Bin[] = Array.from({ length: count }, (_, i) => ({
    start: lo + i * width,
    end: lo + (i + 1) * width,
    count: 0,
  }));
  for (const v of finite) {
    const index = Math.min(count - 1, Math.floor((v - lo) / width));
    bins[index].count += 1;
  }
  return bins;
}

/** Step of 1, 2, 5 or 10 times a power of ten that gives roughly `count` intervals over `span`. */
export function niceStep(span: number, count: number): number {
  if (!(span > 0) || !Number.isFinite(span)) return 1;
  const raw = span / Math.max(1, count);
  const magnitude = Math.pow(10, Math.floor(Math.log10(raw)));
  const fraction = raw / magnitude;
  const nice = fraction <= 1 ? 1 : fraction <= 2 ? 2 : fraction <= 5 ? 5 : 10;
  return nice * magnitude;
}

/**
 * Axis range that does not have to include zero, for scatter-style charts.
 * Always returns min < max and ticks that land exactly on multiples of the step.
 */
export function niceRange(values: readonly number[], count = 5): { min: number; max: number; ticks: number[]; step: number } {
  const finite = values.filter((v) => Number.isFinite(v));
  let lo = finite.length > 0 ? Math.min(...finite) : 0;
  let hi = finite.length > 0 ? Math.max(...finite) : 1;
  if (lo === hi) {
    const pad = lo === 0 ? 1 : Math.abs(lo) * 0.1;
    lo -= pad;
    hi += pad;
  }
  const step = niceStep(hi - lo, count);
  const min = Math.floor(lo / step) * step;
  const max = Math.ceil(hi / step) * step;
  const ticks: number[] = [];
  const total = Math.round((max - min) / step);
  for (let i = 0; i <= total; i += 1) ticks.push(Number((min + i * step).toPrecision(12)));
  return { min: Number(min.toPrecision(12)), max: Number(max.toPrecision(12)), ticks, step };
}

/** Uses inferred bounds by default and accepts safe, explicit bounds from the inspector. */
export function boundedExtent(
  values: readonly number[],
  minOverride?: number,
  maxOverride?: number,
  includeZero = true,
  count = 4,
): { min: number; max: number; ticks: number[]; step: number } {
  const natural: { min: number; max: number; ticks: number[]; step: number } = includeZero
    ? (() => { const extent = niceExtent(values, count); return { ...extent, step: (extent.max - extent.min) / count }; })()
    : niceRange(values, count);
  let min = Number.isFinite(minOverride) ? minOverride as number : natural.min;
  let max = Number.isFinite(maxOverride) ? maxOverride as number : natural.max;
  // Bar-like encodings should never imply a truncated zero baseline.
  if (includeZero) { min = Math.min(0, min); max = Math.max(0, max); }
  if (!(min < max)) return natural;
  const step = (max - min) / count;
  return { min, max, step, ticks: Array.from({ length: count + 1 }, (_, index) => min + step * index) };
}

/**
 * Number text that stays readable for very small and very large values, where
 * formatNumber (one decimal) would print 0.003 as "0". Fixed locale for stable exports.
 */
export function formatSmart(value: number, unit?: string): string {
  if (!Number.isFinite(value)) return "n/a";
  const abs = Math.abs(value);
  let text: string;
  if (abs !== 0 && (abs < 0.01 || abs >= 1e6)) {
    text = value.toExponential(1).replace("e+", "e");
  } else if (abs < 1) {
    text = new Intl.NumberFormat("en-US", { maximumSignificantDigits: 3 }).format(value);
  } else {
    text = numberFormat.format(value);
  }
  if (!unit) return text;
  return unit === "%" ? `${text}%` : `${text} ${unit}`;
}

/** Repeatable pseudo-random offset in [-0.5, 0.5] from an index, so jittered exports never differ. */
export function stableJitter(index: number): number {
  const x = Math.sin((index + 1) * 12.9898) * 43758.5453;
  return x - Math.floor(x) - 0.5;
}
