import type { LineSpacing, TextStyle } from "../template/types";
import { cmToTwips, ptToHalfPoints, ptToTwips } from "../template/units";
import { PPR_ORDER, RPR_ORDER } from "../ooxml/order";
import {
  createW,
  getW,
  insertOrdered,
  NS,
  ownerDoc,
  putW,
  removeW,
  removeWChildren,
  wChild,
  type XmlElement,
} from "../ooxml/xml";

export const JC: Record<TextStyle["alignment"], string> = {
  left: "left",
  center: "center",
  right: "right",
  justify: "both",
};

export function lineAttrs(ls: LineSpacing): Record<string, string | number> {
  if (ls.mode === "multiple") return { line: Math.round(240 * ls.value), lineRule: "auto" };
  return { line: ptToTwips(ls.value), lineRule: ls.mode === "exact" ? "exact" : "atLeast" };
}

const SYMBOL_FONT = /symbol|wingdings|webdings|dingbat|marlett|math|emoji/i;

export function isSymbolFont(name: string | null): boolean {
  return !!name && SYMBOL_FONT.test(name);
}

/** Paragraph-level properties the template controls on a style. */
export const MANAGED_PPR = ["keepNext", "keepLines", "pageBreakBefore", "spacing", "ind", "contextualSpacing", "jc", "outlineLvl"] as const;
export const MANAGED_RPR = ["rFonts", "b", "bCs", "i", "iCs", "caps", "smallCaps", "strike", "dstrike", "color", "spacing", "sz", "szCs", "u", "kern"] as const;

export function writeParagraphProps(
  pPr: XmlElement,
  s: TextStyle,
  opts: { outlineLevel?: number | null; keepIndent?: boolean } = {},
): void {
  removeWChildren(pPr, MANAGED_PPR.filter((n) => !(opts.keepIndent && n === "ind")));
  if (s.keepWithNext) putW(pPr, "keepNext", {}, PPR_ORDER);
  else putW(pPr, "keepNext", { val: 0 }, PPR_ORDER);
  if (s.keepLinesTogether) putW(pPr, "keepLines", {}, PPR_ORDER);
  else putW(pPr, "keepLines", { val: 0 }, PPR_ORDER);
  if (s.pageBreakBefore) putW(pPr, "pageBreakBefore", {}, PPR_ORDER);
  else putW(pPr, "pageBreakBefore", { val: 0 }, PPR_ORDER);
  putW(
    pPr,
    "spacing",
    { before: ptToTwips(s.spacingBefore), after: ptToTwips(s.spacingAfter), ...lineAttrs(s.lineSpacing) },
    PPR_ORDER,
  );
  if (!opts.keepIndent) {
    const ind: Record<string, string | number> = {
      left: cmToTwips(s.indentLeft),
      right: cmToTwips(s.indentRight),
    };
    if (s.hanging > 0) ind.hanging = cmToTwips(s.hanging);
    else ind.firstLine = cmToTwips(s.firstLine);
    putW(pPr, "ind", ind, PPR_ORDER);
  }
  putW(pPr, "contextualSpacing", { val: 0 }, PPR_ORDER);
  putW(pPr, "jc", { val: JC[s.alignment] }, PPR_ORDER);
  if (opts.outlineLevel !== undefined && opts.outlineLevel !== null) {
    putW(pPr, "outlineLvl", { val: opts.outlineLevel }, PPR_ORDER);
  }
}

export function writeRunProps(rPr: XmlElement, s: TextStyle): void {
  removeWChildren(rPr, MANAGED_RPR);
  putW(rPr, "rFonts", { ascii: s.fontFamily, hAnsi: s.fontFamily, cs: s.fontFamily }, RPR_ORDER);
  putW(rPr, "b", s.bold ? {} : { val: 0 }, RPR_ORDER);
  putW(rPr, "bCs", s.bold ? {} : { val: 0 }, RPR_ORDER);
  putW(rPr, "i", s.italic ? {} : { val: 0 }, RPR_ORDER);
  putW(rPr, "iCs", s.italic ? {} : { val: 0 }, RPR_ORDER);
  putW(rPr, "caps", s.allCaps ? {} : { val: 0 }, RPR_ORDER);
  putW(rPr, "strike", s.strike ? {} : { val: 0 }, RPR_ORDER);
  putW(rPr, "color", { val: normalizeHex(s.color) }, RPR_ORDER);
  if (s.characterSpacing) putW(rPr, "spacing", { val: ptToTwips(s.characterSpacing) }, RPR_ORDER);
  putW(rPr, "sz", { val: ptToHalfPoints(s.fontSize) }, RPR_ORDER);
  putW(rPr, "szCs", { val: ptToHalfPoints(s.fontSize) }, RPR_ORDER);
  putW(rPr, "u", { val: s.underline ? "single" : "none" }, RPR_ORDER);
}

export function normalizeHex(c: string): string {
  const v = (c || "").replace(/^#/, "").trim().toUpperCase();
  return /^[0-9A-F]{6}$/.test(v) ? v : "000000";
}

/** pPr must be the first child of w:p. */
export function ensurePPr(p: XmlElement): XmlElement {
  const existing = wChild(p, "pPr");
  if (existing) return existing;
  const el = createW(ownerDoc(p), "pPr");
  p.insertBefore(el, p.firstChild);
  return el;
}

export function ensureRPr(r: XmlElement): XmlElement {
  const existing = wChild(r, "rPr");
  if (existing) return existing;
  const el = createW(ownerDoc(r), "rPr");
  r.insertBefore(el, r.firstChild);
  return el;
}

export function setPStyle(pPr: XmlElement, styleId: string | null): void {
  if (!styleId) {
    removeWChildren(pPr, ["pStyle"]);
    return;
  }
  putW(pPr, "pStyle", { val: styleId }, PPR_ORDER);
}

export interface RunCleanOptions {
  stripEmphasis: boolean; // b, i, u, caps
  stripColor: "all" | "black-only" | "none";
  linkedCharStyles: Set<string>;
}

/** Remove direct font/size overrides from a run (or paragraph-mark) rPr. Returns #props removed. */
export function cleanRunProps(rPr: XmlElement | null, o: RunCleanOptions): number {
  if (!rPr) return 0;
  let removed = 0;
  const rFonts = wChild(rPr, "rFonts");
  if (rFonts) {
    const ascii = getW(rFonts, "ascii") ?? getW(rFonts, "hAnsi");
    if (!isSymbolFont(ascii)) {
      for (const a of ["ascii", "hAnsi", "cs", "asciiTheme", "hAnsiTheme", "cstheme", "hint"]) {
        if (rFonts.hasAttributeNS(NS.w, a)) {
          removeW(rFonts, a);
          removed++;
        }
      }
      // keep east-asian font choices (CJK text)
      const remaining = ["eastAsia", "eastAsiaTheme"].some((a) => rFonts.hasAttributeNS(NS.w, a));
      if (!remaining) rPr.removeChild(rFonts);
    }
  }
  removed += removeWChildren(rPr, ["sz", "szCs", "spacing", "w", "kern"]);
  const rStyle = getW(wChild(rPr, "rStyle"), "val");
  if (rStyle && o.linkedCharStyles.has(rStyle)) removed += removeWChildren(rPr, ["rStyle"]);
  const color = wChild(rPr, "color");
  if (color && o.stripColor !== "none") {
    const v = (getW(color, "val") ?? "").toUpperCase();
    if (o.stripColor === "all" || v === "000000" || v === "AUTO") {
      rPr.removeChild(color);
      removed++;
    }
  }
  if (o.stripEmphasis) removed += removeWChildren(rPr, ["b", "bCs", "i", "iCs", "u", "caps", "smallCaps"]);
  return removed;
}

export function removeIfEmpty(el: XmlElement | null): void {
  if (el && !el.firstChild && el.attributes.length === 0 && el.parentNode) el.parentNode.removeChild(el);
}

export { insertOrdered };
