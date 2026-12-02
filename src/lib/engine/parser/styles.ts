import type { Alignment } from "../template/types";
import {
  descendantsNS,
  getW,
  NS,
  onOff,
  wChild,
  wChildren,
  type XmlDocument,
  type XmlElement,
} from "../ooxml/xml";
import { twipsToCm, twipsToPt } from "../template/units";

export interface StyleDef {
  id: string;
  name: string;
  nameLower: string;
  type: string;
  basedOn: string | null;
  link: string | null;
  isDefault: boolean;
  pPr: XmlElement | null;
  rPr: XmlElement | null;
  el: XmlElement;
}

export interface EffectiveRun {
  font: string;
  size: number;
  bold: boolean;
  italic: boolean;
  underline: boolean;
  caps: boolean;
}

export interface EffectivePara {
  alignment: Alignment;
  spacingBefore: number;
  spacingAfter: number;
  indentLeft: number;
  firstLine: number;
  outlineLevel: number | null;
  numId: string | null;
  ilvl: number;
}

export function mapJc(v: string | null): Alignment | null {
  switch (v) {
    case "left":
    case "start":
      return "left";
    case "center":
      return "center";
    case "right":
    case "end":
      return "right";
    case "both":
    case "distribute":
    case "lowKashida":
    case "mediumKashida":
    case "highKashida":
    case "thaiDistribute":
      return "justify";
    default:
      return null;
  }
}

export function readThemeFonts(theme: XmlDocument | null): { major: string | null; minor: string | null } {
  if (!theme) return { major: null, minor: null };
  const get = (tag: string) => {
    const el = descendantsNS(theme, NS.a, tag)[0];
    const latin = el ? descendantsNS(el, NS.a, "latin")[0] : null;
    return latin?.getAttribute("typeface") || null;
  };
  return { major: get("majorFont"), minor: get("minorFont") };
}

export class NumberingInfo {
  private nums = new Map<string, { abstractId: string; overrides: Map<number, string> }>();
  private abstracts = new Map<string, Map<number, string>>();

  constructor(doc: XmlDocument | null) {
    if (!doc || !doc.documentElement) return;
    const root = doc.documentElement as unknown as XmlElement;
    for (const an of wChildren(root, "abstractNum")) {
      const id = getW(an, "abstractNumId") ?? "";
      const lv = new Map<number, string>();
      for (const l of wChildren(an, "lvl")) {
        lv.set(Number(getW(l, "ilvl") ?? 0), getW(wChild(l, "numFmt"), "val") ?? "decimal");
      }
      this.abstracts.set(id, lv);
    }
    for (const n of wChildren(root, "num")) {
      const id = getW(n, "numId") ?? "";
      const abstractId = getW(wChild(n, "abstractNumId"), "val") ?? "";
      const overrides = new Map<number, string>();
      for (const o of wChildren(n, "lvlOverride")) {
        const lvl = wChild(o, "lvl");
        const fmt = lvl ? getW(wChild(lvl, "numFmt"), "val") : null;
        if (fmt) overrides.set(Number(getW(o, "ilvl") ?? 0), fmt);
      }
      this.nums.set(id, { abstractId, overrides });
    }
  }

  format(numId: string | null, ilvl: number): string | null {
    if (!numId || numId === "0") return null;
    const n = this.nums.get(numId);
    if (!n) return null;
    return n.overrides.get(ilvl) ?? this.abstracts.get(n.abstractId)?.get(ilvl) ?? "decimal";
  }
}

export class StyleResolver {
  styles = new Map<string, StyleDef>();
  byName = new Map<string, StyleDef>();
  defaultRPr: XmlElement | null = null;
  defaultPPr: XmlElement | null = null;
  defaultParagraphStyle: string | null = null;

  constructor(
    stylesDoc: XmlDocument | null,
    public theme: { major: string | null; minor: string | null },
  ) {
    if (!stylesDoc?.documentElement) return;
    const root = stylesDoc.documentElement as unknown as XmlElement;
    const dd = wChild(root, "docDefaults");
    this.defaultRPr = wChild(wChild(dd, "rPrDefault"), "rPr");
    this.defaultPPr = wChild(wChild(dd, "pPrDefault"), "pPr");
    for (const s of wChildren(root, "style")) {
      const id = getW(s, "styleId") ?? "";
      const name = getW(wChild(s, "name"), "val") ?? id;
      const def: StyleDef = {
        id,
        name,
        nameLower: name.toLowerCase(),
        type: getW(s, "type") ?? "paragraph",
        basedOn: getW(wChild(s, "basedOn"), "val"),
        link: getW(wChild(s, "link"), "val"),
        isDefault: getW(s, "default") === "1" || getW(s, "default") === "true",
        pPr: wChild(s, "pPr"),
        rPr: wChild(s, "rPr"),
        el: s,
      };
      this.styles.set(id, def);
      if (!this.byName.has(def.nameLower)) this.byName.set(def.nameLower, def);
      if (def.type === "paragraph" && (getW(s, "default") === "1" || getW(s, "default") === "true")) {
        this.defaultParagraphStyle = id;
      }
    }
  }

  get(id: string | null): StyleDef | undefined {
    return id ? this.styles.get(id) : undefined;
  }

  /** Style chain, base-most first. */
  chain(id: string | null): StyleDef[] {
    const out: StyleDef[] = [];
    const seen = new Set<string>();
    let cur = id ? this.styles.get(id) : undefined;
    if (!cur && this.defaultParagraphStyle && id === null) cur = this.styles.get(this.defaultParagraphStyle);
    while (cur && !seen.has(cur.id) && out.length < 20) {
      seen.add(cur.id);
      out.unshift(cur);
      cur = cur.basedOn ? this.styles.get(cur.basedOn) : undefined;
    }
    return out;
  }

  paragraphChain(styleId: string | null): StyleDef[] {
    return this.chain(styleId ?? this.defaultParagraphStyle);
  }

  resolveFont(rFonts: XmlElement | null): string | null {
    if (!rFonts) return null;
    const theme = getW(rFonts, "asciiTheme") ?? getW(rFonts, "hAnsiTheme");
    if (theme) {
      const t = theme.startsWith("major") ? this.theme.major : this.theme.minor;
      if (t) return t;
    }
    return getW(rFonts, "ascii") ?? getW(rFonts, "hAnsi") ?? getW(rFonts, "cs") ?? getW(rFonts, "eastAsia");
  }

  private applyRPr(acc: EffectiveRun, rPr: XmlElement | null) {
    if (!rPr) return;
    const f = this.resolveFont(wChild(rPr, "rFonts"));
    if (f) acc.font = f;
    const sz = getW(wChild(rPr, "sz"), "val");
    if (sz && !Number.isNaN(Number(sz))) acc.size = Number(sz) / 2;
    const b = onOff(wChild(rPr, "b"));
    if (b !== undefined) acc.bold = b;
    const i = onOff(wChild(rPr, "i"));
    if (i !== undefined) acc.italic = i;
    const u = wChild(rPr, "u");
    if (u) acc.underline = (getW(u, "val") ?? "single") !== "none";
    const caps = onOff(wChild(rPr, "caps"));
    if (caps !== undefined) acc.caps = caps;
  }

  effectiveRun(paraStyleId: string | null, rStyleId: string | null, rPr: XmlElement | null): EffectiveRun {
    const acc: EffectiveRun = {
      font: this.theme.minor ?? "Times New Roman",
      size: 10,
      bold: false,
      italic: false,
      underline: false,
      caps: false,
    };
    this.applyRPr(acc, this.defaultRPr);
    for (const s of this.paragraphChain(paraStyleId)) this.applyRPr(acc, s.rPr);
    if (rStyleId) for (const s of this.chain(rStyleId)) this.applyRPr(acc, s.rPr);
    this.applyRPr(acc, rPr);
    return acc;
  }

  private applyPPr(acc: EffectivePara, pPr: XmlElement | null) {
    if (!pPr) return;
    const jc = mapJc(getW(wChild(pPr, "jc"), "val"));
    if (jc) acc.alignment = jc;
    const sp = wChild(pPr, "spacing");
    if (sp) {
      const b = getW(sp, "before");
      const a = getW(sp, "after");
      if (b !== null) acc.spacingBefore = twipsToPt(Number(b));
      if (a !== null) acc.spacingAfter = twipsToPt(Number(a));
    }
    const ind = wChild(pPr, "ind");
    if (ind) {
      const l = getW(ind, "left") ?? getW(ind, "start");
      if (l !== null) acc.indentLeft = twipsToCm(Number(l));
      const fl = getW(ind, "firstLine");
      const h = getW(ind, "hanging");
      if (fl !== null) acc.firstLine = twipsToCm(Number(fl));
      if (h !== null) acc.firstLine = -twipsToCm(Number(h));
    }
    const ol = getW(wChild(pPr, "outlineLvl"), "val");
    if (ol !== null) {
      const n = Number(ol);
      acc.outlineLevel = n >= 0 && n < 9 ? n : null;
    }
    const numPr = wChild(pPr, "numPr");
    if (numPr) {
      const id = getW(wChild(numPr, "numId"), "val");
      if (id !== null) acc.numId = id;
      const lvl = getW(wChild(numPr, "ilvl"), "val");
      if (lvl !== null) acc.ilvl = Number(lvl);
    }
  }

  effectiveParagraph(styleId: string | null, pPr: XmlElement | null): EffectivePara {
    const acc: EffectivePara = {
      alignment: "left",
      spacingBefore: 0,
      spacingAfter: 0,
      indentLeft: 0,
      firstLine: 0,
      outlineLevel: null,
      numId: null,
      ilvl: 0,
    };
    this.applyPPr(acc, this.defaultPPr);
    for (const s of this.paragraphChain(styleId)) this.applyPPr(acc, s.pPr);
    // outline level from the Normal style should not count as a heading
    this.applyPPr(acc, pPr);
    return acc;
  }

  /** Heading level (1-9) implied by the style itself, or null. */
  headingLevel(styleId: string | null): number | null {
    const chain = this.paragraphChain(styleId);
    const own = chain[chain.length - 1];
    if (!own) return null;
    const m = /^heading\s*([1-9])$/.exec(own.nameLower);
    if (m) return Number(m[1]);
    for (let i = chain.length - 1; i >= 0; i--) {
      const s = chain[i];
      const hm = /^heading\s*([1-9])$/.exec(s.nameLower);
      if (hm) return Number(hm[1]);
      const ol = getW(wChild(s.pPr, "outlineLvl"), "val");
      if (ol !== null && Number(ol) < 9) return Number(ol) + 1;
    }
    return null;
  }

  kind(styleId: string | null): "title" | "subtitle" | "caption" | "toc" | "list" | "heading" | "normal" | "other" {
    const chain = this.paragraphChain(styleId);
    const own = chain[chain.length - 1];
    if (!own) return "normal";
    const n = own.nameLower;
    if (n === "title") return "title";
    if (n === "subtitle") return "subtitle";
    if (n === "caption") return "caption";
    if (/^toc\s*\d|^toc heading|^table of figures/.test(n)) return "toc";
    if (/^list( paragraph| bullet| number| continue)?\b/.test(n)) return "list";
    if (this.headingLevel(styleId) !== null) return "heading";
    if (n === "normal" || own.isDefault) return "normal";
    return "other";
  }

  /** Paragraph style IDs whose linked character style should be stripped from runs. */
  linkedCharStyles(): Set<string> {
    const out = new Set<string>();
    for (const s of this.styles.values()) {
      if (s.type === "character" && s.link) {
        const p = this.styles.get(s.link);
        if (p && (this.headingLevel(p.id) !== null || ["title", "subtitle"].includes(p.nameLower))) out.add(s.id);
      }
    }
    return out;
  }
}
