import type { PaperSize } from "./types";

/** 1 cm = 567 twips (1440 / 2.54 = 566.93). */
export const cmToTwips = (cm: number) => Math.round((cm * 1440) / 2.54);
export const twipsToCm = (tw: number) => (tw * 2.54) / 1440;
export const ptToTwips = (pt: number) => Math.round(pt * 20);
export const twipsToPt = (tw: number) => tw / 20;
export const ptToHalfPoints = (pt: number) => Math.round(pt * 2);
export const cmToIn = (cm: number) => cm / 2.54;
export const inToCm = (inch: number) => inch * 2.54;

export type LengthUnit = "cm" | "in";

export function displayLength(cm: number, unit: LengthUnit, digits = 2): number {
  const v = unit === "cm" ? cm : cmToIn(cm);
  return Math.round(v * 10 ** digits) / 10 ** digits;
}

export function parseLength(value: number, unit: LengthUnit): number {
  return unit === "cm" ? value : inToCm(value);
}

/** Paper sizes in cm (portrait). Twip values match what Word writes. */
export const PAPER_SIZES: Record<Exclude<PaperSize, "Custom">, { w: number; h: number; label: string }> = {
  A4: { w: 21.0, h: 29.7, label: "A4 (21 × 29.7 cm)" },
  A3: { w: 29.7, h: 42.0, label: "A3 (29.7 × 42 cm)" },
  A5: { w: 14.8, h: 21.0, label: "A5 (14.8 × 21 cm)" },
  Letter: { w: 21.59, h: 27.94, label: "Letter (8.5 × 11 in)" },
  Legal: { w: 21.59, h: 35.56, label: "Legal (8.5 × 14 in)" },
};

/** Exact twip dimensions Word uses, to avoid rounding mismatches in the UI. */
export const PAPER_TWIPS: Record<Exclude<PaperSize, "Custom">, { w: number; h: number }> = {
  A4: { w: 11906, h: 16838 },
  A3: { w: 16838, h: 23811 },
  A5: { w: 8391, h: 11906 },
  Letter: { w: 12240, h: 15840 },
  Legal: { w: 12240, h: 20160 },
};

export function detectPaperSize(wTw: number, hTw: number): PaperSize {
  const [a, b] = wTw < hTw ? [wTw, hTw] : [hTw, wTw];
  for (const [k, v] of Object.entries(PAPER_TWIPS)) {
    if (Math.abs(v.w - a) < 60 && Math.abs(v.h - b) < 60) return k as PaperSize;
  }
  return "Custom";
}
