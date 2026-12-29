import type { PaletteId } from "@/data/types";

/**
 * Categorical palettes. "okabe-ito" is the published colour-blind-safe set.
 * Colours are never the only carrier of meaning: legends and value labels
 * are available on every chart.
 */
export const PALETTES: Record<PaletteId, { label: string; colours: readonly string[] }> = {
  indigo: {
    label: "Indigo",
    colours: ["#3B4CCA", "#0E7490", "#B45309", "#15803D", "#9333EA", "#BE123C", "#0F766E", "#4338CA"],
  },
  "okabe-ito": {
    label: "Colour-blind safe",
    colours: ["#E69F00", "#56B4E9", "#009E73", "#F0E442", "#0072B2", "#D55E00", "#CC79A7", "#000000"],
  },
  slate: {
    label: "Slate",
    colours: ["#334155", "#64748B", "#0EA5E9", "#14B8A6", "#A3A3A3", "#475569", "#38BDF8", "#94A3B8"],
  },
  monochrome: {
    label: "Monochrome",
    colours: ["#111827", "#374151", "#6B7280", "#9CA3AF", "#4B5563", "#1F2937", "#D1D5DB", "#525252"],
  },
  "tol-bright": {
    label: "Tol bright",
    colours: ["#4477AA", "#EE6677", "#228833", "#CCBB44", "#66CCEE", "#AA3377", "#BBBBBB", "#000000"],
  },
  pastel: {
    label: "Pastel",
    colours: ["#8FB8DE", "#F2A6A6", "#A8CFA8", "#E8D28B", "#B9A6D8", "#7EC9C1", "#E5A6CB", "#A7A7A7"],
  },
};

export function seriesColour(palette: PaletteId, index: number): string {
  const { colours } = PALETTES[palette];
  return colours[index % colours.length];
}

function hexToRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** Light-to-dark ramp built from the palette's first colour. t runs from 0 (lowest) to 1 (highest). */
export function sequentialColour(palette: PaletteId, t: number): string {
  const [r, g, b] = hexToRgb(PALETTES[palette].colours[0]);
  const k = Math.min(1, Math.max(0, Number.isFinite(t) ? t : 0));
  const mix = (low: number, high: number) => Math.round(low + (high - low) * k);
  const toHex = (v: number) => v.toString(16).padStart(2, "0");
  return `#${toHex(mix(246, r))}${toHex(mix(248, g))}${toHex(mix(251, b))}`;
}

/** Black or white, whichever reads better on the given colour (WCAG relative luminance). */
export function readableOn(hex: string): string {
  const channel = (v: number) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  };
  const [r, g, b] = hexToRgb(hex);
  const luminance = 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
  return luminance > 0.4 ? "#1b1f24" : "#ffffff";
}
