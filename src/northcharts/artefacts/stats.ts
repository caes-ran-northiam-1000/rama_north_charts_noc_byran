/** Small, pure statistics helpers. No DOM, no randomness: the same input always gives the same figure. */

const finite = (values: readonly number[]) => values.filter((v) => Number.isFinite(v));

export function mean(values: readonly number[]): number {
  const v = finite(values);
  return v.length === 0 ? NaN : v.reduce((s, x) => s + x, 0) / v.length;
}

/** Quantile of an ascending array using linear interpolation (the common "type 7" definition). */
export function quantileSorted(sorted: readonly number[], p: number): number {
  if (sorted.length === 0) return NaN;
  if (sorted.length === 1) return sorted[0];
  const position = Math.min(1, Math.max(0, p)) * (sorted.length - 1);
  const lower = Math.floor(position);
  const upper = Math.ceil(position);
  return sorted[lower] + (sorted[upper] - sorted[lower]) * (position - lower);
}

export interface BoxStats {
  n: number;
  min: number;
  q1: number;
  median: number;
  q3: number;
  max: number;
  mean: number;
  /** Furthest data points still within 1.5 x IQR of the box (Tukey). */
  lowerWhisker: number;
  upperWhisker: number;
  outliers: number[];
}

export function boxStats(values: readonly number[]): BoxStats | null {
  const sorted = finite(values).sort((a, b) => a - b);
  if (sorted.length === 0) return null;
  const q1 = quantileSorted(sorted, 0.25);
  const median = quantileSorted(sorted, 0.5);
  const q3 = quantileSorted(sorted, 0.75);
  const iqr = q3 - q1;
  const lowFence = q1 - 1.5 * iqr;
  const highFence = q3 + 1.5 * iqr;
  const inside = sorted.filter((v) => v >= lowFence && v <= highFence);
  return {
    n: sorted.length,
    min: sorted[0],
    q1,
    median,
    q3,
    max: sorted[sorted.length - 1],
    mean: mean(sorted),
    lowerWhisker: inside.length > 0 ? inside[0] : q1,
    upperWhisker: inside.length > 0 ? inside[inside.length - 1] : q3,
    outliers: sorted.filter((v) => v < lowFence || v > highFence),
  };
}

export interface Regression {
  n: number;
  slope: number;
  intercept: number;
  /** Coefficient of determination, 0 to 1. */
  r2: number;
  /** Pearson correlation, -1 to 1. */
  r: number;
}

/** Ordinary least squares. Returns null when there is no x variation or fewer than two points. */
export function linearRegression(xs: readonly number[], ys: readonly number[]): Regression | null {
  const n = Math.min(xs.length, ys.length);
  if (n < 2) return null;
  const mx = mean(xs.slice(0, n));
  const my = mean(ys.slice(0, n));
  let sxx = 0;
  let syy = 0;
  let sxy = 0;
  for (let i = 0; i < n; i += 1) {
    const dx = xs[i] - mx;
    const dy = ys[i] - my;
    sxx += dx * dx;
    syy += dy * dy;
    sxy += dx * dy;
  }
  if (sxx === 0) return null;
  const slope = sxy / sxx;
  const intercept = my - slope * mx;
  const r = syy === 0 ? 0 : sxy / Math.sqrt(sxx * syy);
  return { n, slope, intercept, r2: r * r, r };
}

/** Groups values by key, keeping first-appearance order so output is stable. */
export function groupValues<T extends { label: string; value: number }>(points: readonly T[]): Array<{ label: string; values: number[] }> {
  const groups = new Map<string, number[]>();
  for (const p of points) {
    const list = groups.get(p.label);
    if (list) list.push(p.value);
    else groups.set(p.label, [p.value]);
  }
  return [...groups].map(([label, values]) => ({ label, values }));
}
