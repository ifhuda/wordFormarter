import type { TextPattern } from "../types";

const ROMAN = /^[IVXLCDM]+$/;

export function romanToInt(s: string): number {
  const map: Record<string, number> = { I: 1, V: 5, X: 10, L: 50, C: 100, D: 500, M: 1000 };
  let total = 0;
  const up = s.toUpperCase();
  for (let i = 0; i < up.length; i++) {
    const v = map[up[i]] ?? 0;
    const next = map[up[i + 1]] ?? 0;
    total += v < next ? -v : v;
  }
  return total;
}

/**
 * Recognise heading-like numbering typed as text: "BAB I", "1. PENDAHULUAN",
 * "1.1 Latar Belakang", "A. Subjudul", "I. Subjudul", "a) ...".
 */
export function detectTextPattern(raw: string): TextPattern | null {
  const t = raw.replace(/^[\s ]+/, "");
  if (!t) return null;

  let m = /^(BAB|Bab|CHAPTER|Chapter)\s+([IVXLCDM]+|\d{1,2})\b/.exec(t);
  if (m) return { kind: "bab", depth: 1, label: `${m[1]} ${m[2]}`, strong: true };

  m = /^(BAGIAN|Bagian|PART|Part|LAMPIRAN|Lampiran|APPENDIX|Appendix)\s+([IVXLCDM]+|\d{1,2}|[A-Z])\b/.exec(t);
  if (m) return { kind: "chapterWord", depth: 1, label: `${m[1]} ${m[2]}`, strong: true };

  // 1.1 / 1.1.1 / 2.3.4.5 (optionally trailing dot), followed by text
  m = /^(\d{1,3}(?:\.\d{1,3}){1,5})\.?[\s \t]+(\S)/.exec(t);
  if (m) {
    const depth = m[1].split(".").length;
    return { kind: "dotted", depth, label: m[1], strong: /[A-ZÀ-ɏ]/.test(m[2]) };
  }

  // 1. PENDAHULUAN
  m = /^(\d{1,3})\.[\s \t]+(\S)/.exec(t);
  if (m) return { kind: "dotted", depth: 1, label: m[1], strong: false };

  // 1) or (1)
  m = /^\(?(\d{1,2})\)[\s \t]+\S/.exec(t);
  if (m) return { kind: "paren", depth: 1, label: m[1], strong: false };

  // I. / II. / IV.
  m = /^([IVXLCDM]{1,6})\.[\s \t]+\S/.exec(t);
  if (m && ROMAN.test(m[1]) && romanToInt(m[1]) > 0 && romanToInt(m[1]) < 40) {
    return { kind: "upperRoman", depth: 1, label: m[1], strong: false };
  }

  // A. Subjudul
  m = /^([A-Z])\.[\s \t]+\S/.exec(t);
  if (m) return { kind: "upperAlpha", depth: 1, label: m[1], strong: false };

  // ii. / iv)
  m = /^((?:ii|iii|iv|vi|vii|viii|ix|xi|xii))[.)][\s \t]+\S/.exec(t);
  if (m) return { kind: "lowerRoman", depth: 1, label: m[1], strong: false };

  // a. / a)
  m = /^([a-z])[.)][\s \t]+\S/.exec(t);
  if (m) return { kind: "lowerAlpha", depth: 1, label: m[1], strong: false };

  return null;
}

export const CAPTION_RE =
  /^(Tabel|Table|Gambar|Figure|Fig\.|Grafik|Chart|Diagram|Bagan|Lampiran Gambar|Ilustrasi|Persamaan|Equation)\s+([0-9IVX]+(?:[.\-][0-9]+)*)\b/i;

export const MANUAL_BULLET_RE = /^[\s ]*([•●○◦▪■□►▶➢✓✔\-–—*])[\s \t]+\S/;
