import { DocxPackage, REL_TYPES } from "../ooxml/package";
import {
  descendantsNS,
  getW,
  onOff,
  textContent,
  wChild,
  wChildren,
  wDescendants,
  type XmlElement,
} from "../ooxml/xml";
import { paragraphRuns, paragraphText, runHasDrawing, runHasPageBreak, runText, walkBody } from "../ooxml/walk";
import { NumberingInfo, readThemeFonts, StyleResolver } from "./styles";
import { detectTextPattern, MANUAL_BULLET_RE } from "../detection/patterns";
import { detectStructure } from "../detection/detect";
import type {
  DocumentModel,
  DocumentStats,
  ParagraphBlock,
  ParagraphFeatures,
  SectionInfo,
  TableBlock,
} from "../types";
import { detectPaperSize, twipsToCm } from "../template/units";

const WP_NS = "http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing";
const V_NS = "urn:schemas-microsoft-com:vml";

export interface ParseContext {
  pkg: DocxPackage;
  resolver: StyleResolver;
  numbering: NumberingInfo;
  body: XmlElement;
}

export async function loadContext(pkg: DocxPackage): Promise<ParseContext> {
  const doc = await pkg.xml(pkg.mainPart);
  const body = wChild(doc.documentElement as unknown as XmlElement, "body");
  if (!body) throw new Error("Document has no body.");
  const stylesPath = await pkg.relatedPart(REL_TYPES.styles);
  const themePath = await pkg.relatedPart(REL_TYPES.theme);
  const numberingPath = await pkg.relatedPart(REL_TYPES.numbering);
  const stylesDoc = stylesPath ? await pkg.xmlIfExists(stylesPath) : null;
  const themeDoc = themePath ? await pkg.xmlIfExists(themePath) : null;
  const numberingDoc = numberingPath ? await pkg.xmlIfExists(numberingPath) : null;
  const resolver = new StyleResolver(stylesDoc, readThemeFonts(themeDoc));
  return { pkg, resolver, numbering: new NumberingInfo(numberingDoc), body };
}

function round1(n: number) {
  return Math.round(n * 10) / 10;
}

export function computeFeatures(
  p: XmlElement,
  ctx: Pick<ParseContext, "resolver" | "numbering">,
  inToc: boolean,
): { text: string; styleId: string | null; features: ParagraphFeatures } {
  const { resolver, numbering } = ctx;
  const pPr = wChild(p, "pPr");
  const styleId = getW(wChild(pPr, "pStyle"), "val");
  const para = resolver.effectiveParagraph(styleId, pPr);
  const runs = paragraphRuns(p, false);
  const text = paragraphText(p);
  const trimmed = text.trim();

  const fontWeight = new Map<string, number>();
  const sizeWeight = new Map<number, number>();
  let chars = 0,
    bold = 0,
    italic = 0,
    underline = 0,
    letters = 0,
    upper = 0,
    directRuns = 0;
  let hasDrawing = false,
    hasPageBreak = false;

  for (const r of runs) {
    const rPr = wChild(r, "rPr");
    if (rPr && (wChild(rPr, "rFonts") || wChild(rPr, "sz"))) directRuns++;
    if (runHasDrawing(r)) hasDrawing = true;
    if (runHasPageBreak(r)) hasPageBreak = true;
    const t = runText(r);
    const visible = t.replace(/\s/g, "");
    if (!visible) continue;
    const eff = resolver.effectiveRun(styleId, getW(wChild(rPr, "rStyle"), "val"), rPr);
    const n = visible.length;
    chars += n;
    fontWeight.set(eff.font, (fontWeight.get(eff.font) ?? 0) + n);
    sizeWeight.set(eff.size, (sizeWeight.get(eff.size) ?? 0) + n);
    if (eff.bold) bold += n;
    if (eff.italic) italic += n;
    if (eff.underline) underline += n;
    for (const ch of visible) {
      if (/\p{L}/u.test(ch)) {
        letters++;
        if (eff.caps || (ch === ch.toUpperCase() && ch !== ch.toLowerCase())) upper++;
      }
    }
  }
  // Empty paragraph: take size from the paragraph mark
  if (chars === 0) {
    const eff = resolver.effectiveRun(styleId, null, wChild(pPr, "rPr"));
    fontWeight.set(eff.font, 1);
    sizeWeight.set(eff.size, 1);
    if (eff.bold) bold = 1;
  }
  const dominant = <T,>(m: Map<T, number>, fallback: T): T => {
    let best = fallback,
      bw = -1;
    for (const [k, w] of m) if (w > bw) (best = k), (bw = w);
    return best;
  };

  const numFmt = numbering.format(para.numId, para.ilvl);
  const styleKind = resolver.kind(styleId);
  const denom = Math.max(chars, 1);
  const features: ParagraphFeatures = {
    length: trimmed.length,
    wordCount: trimmed ? trimmed.split(/\s+/).length : 0,
    fontSize: dominant(sizeWeight, 11),
    fontFamily: dominant(fontWeight, "Calibri"),
    fontFamilies: [...fontWeight.keys()],
    fontSizes: [...sizeWeight.keys()].sort((a, b) => a - b),
    boldRatio: chars ? bold / denom : bold ? 1 : 0,
    italicRatio: italic / denom,
    underlineRatio: underline / denom,
    capsRatio: letters ? upper / letters : 0,
    alignment: para.alignment,
    spacingBefore: round1(para.spacingBefore),
    spacingAfter: round1(para.spacingAfter),
    indentLeft: Math.round(para.indentLeft * 100) / 100,
    firstLine: Math.round(para.firstLine * 100) / 100,
    hasNumbering: !!numFmt,
    numberingLevel: para.ilvl,
    numberingFormat: numFmt,
    outlineLevel: para.outlineLevel !== null && para.outlineLevel < 9 ? para.outlineLevel : null,
    styleHeadingLevel: resolver.headingLevel(styleId),
    styleKind,
    hasDrawing,
    hasPageBreak: hasPageBreak || onOff(wChild(pPr, "pageBreakBefore")) === true,
    endsSection: !!wChild(pPr, "sectPr"),
    endsWithPunctuation: /[.;,:!?]["')\]]?$/.test(trimmed),
    startsWithManualBullet: MANUAL_BULLET_RE.test(text),
    pattern: detectTextPattern(trimmed),
    inTocField: inToc,
    directFormattingRuns: directRuns,
  };
  return { text, styleId, features };
}

function sectionInfo(sectPr: XmlElement, index: number): SectionInfo {
  const pgSz = wChild(sectPr, "pgSz");
  const pgMar = wChild(sectPr, "pgMar");
  const w = Number(getW(pgSz, "w") ?? 11906);
  const h = Number(getW(pgSz, "h") ?? 16838);
  const orient = getW(pgSz, "orient") === "landscape" || w > h ? "landscape" : "portrait";
  const m = (a: string, d: number) => twipsToCm(Number(getW(pgMar, a) ?? d));
  const r2 = (n: number) => Math.round(n * 100) / 100;
  return {
    index,
    paperSize: detectPaperSize(w, h),
    widthCm: r2(twipsToCm(w)),
    heightCm: r2(twipsToCm(h)),
    orientation: orient,
    margins: {
      top: r2(m("top", 1440)),
      bottom: r2(m("bottom", 1440)),
      left: r2(m("left", 1440)),
      right: r2(m("right", 1440)),
      gutter: r2(m("gutter", 0)),
    },
    headerDistance: r2(m("header", 720)),
    footerDistance: r2(m("footer", 720)),
    hasHeader: wChildren(sectPr, "headerReference").length > 0,
    hasFooter: wChildren(sectPr, "footerReference").length > 0,
    titlePage: onOff(wChild(sectPr, "titlePg")) === true,
    breakType: getW(wChild(sectPr, "type"), "val") ?? "nextPage",
  };
}

export async function parseDocx(data: ArrayBuffer | Uint8Array, fileName = "document.docx"): Promise<DocumentModel> {
  const t0 = typeof performance !== "undefined" ? performance.now() : Date.now();
  const bytes = data instanceof Uint8Array ? data : new Uint8Array(data);
  const pkg = await DocxPackage.load(bytes);
  const ctx = await loadContext(pkg);
  const doc = await pkg.xml(pkg.mainPart);
  const items = walkBody(ctx.body);
  const warnings: string[] = [];

  const paragraphs: ParagraphBlock[] = [];
  const tables: TableBlock[] = [];
  let pIdx = 0,
    tIdx = 0;
  let hasToc = false;

  items.forEach((item, order) => {
    if (item.kind === "p") {
      const instr = wDescendants(item.el, "instrText").map(textContent).join(" ");
      const inToc = item.tocSdt || /\bTOC\b/.test(instr);
      if (inToc) hasToc = true;
      const { text, styleId, features } = computeFeatures(item.el, ctx, inToc);
      const style = ctx.resolver.get(styleId);
      paragraphs.push({
        id: `p:${pIdx}`,
        index: pIdx,
        order,
        text,
        styleId,
        styleName: style?.name ?? (styleId ? styleId : "Normal"),
        features,
        detected: { role: "normal", confidence: 0, source: "default", reasons: [], signature: "" },
        sectionIndex: item.sectionIndex,
      });
      pIdx++;
    } else {
      const rows = wChildren(item.el, "tr");
      const firstRow = rows[0];
      const cols = firstRow ? wChildren(firstRow, "tc").length : 0;
      const preview = firstRow
        ? wChildren(firstRow, "tc")
            .map((tc) => wChildren(tc, "p").map(paragraphText).join(" ").trim())
            .join(" | ")
            .slice(0, 120)
        : "";
      const trPr = firstRow ? wChild(firstRow, "trPr") : null;
      tables.push({
        id: `t:${tIdx}`,
        index: tIdx,
        order,
        rows: rows.length,
        cols,
        preview,
        nested: false,
        hasHeaderRow: !!wChild(trPr, "tblHeader"),
        sectionIndex: item.sectionIndex,
      });
      tIdx++;
    }
  });

  // Sections
  const sectPrs: XmlElement[] = [];
  for (const it of items) {
    if (it.kind === "p") {
      const s = wChild(wChild(it.el, "pPr"), "sectPr");
      if (s) sectPrs.push(s);
    }
  }
  const finalSect = wChild(ctx.body, "sectPr");
  if (finalSect) sectPrs.push(finalSect);
  const sections = sectPrs.map(sectionInfo);
  if (sections.length > 1 && new Set(sections.map((s) => s.orientation)).size > 1) {
    warnings.push("Document mixes portrait and landscape sections.");
  }

  // Detection
  detectStructure(paragraphs);

  // Stats
  const root = doc.documentElement as unknown as XmlElement;
  const allText = paragraphs.map((p) => p.text).join(" ");
  const words = allText.trim() ? allText.trim().split(/\s+/).length : 0;
  const images =
    descendantsNS(root, WP_NS, "inline").length + descendantsNS(root, WP_NS, "anchor").length + descendantsNS(root, V_NS, "imagedata").length;
  const trackedChanges = wDescendants(root, "ins").length + wDescendants(root, "del").length;
  const comments = wDescendants(root, "commentReference").length;
  const pageBreaks =
    wDescendants(root, "br").filter((b) => getW(b, "type") === "page").length +
    paragraphs.filter((p) => p.features.hasPageBreak).length;
  let pagesFromMetadata: number | null = null;
  const app = await pkg.text("docProps/app.xml");
  if (app) {
    const m = /<(?:\w+:)?Pages>(\d+)</.exec(app);
    if (m) pagesFromMetadata = Number(m[1]);
  }
  const stats: DocumentStats = {
    paragraphs: paragraphs.length,
    nonEmptyParagraphs: paragraphs.filter((p) => p.features.length > 0).length,
    words,
    characters: allText.length,
    tables: wDescendants(root, "tbl").length,
    images,
    hyperlinks: wDescendants(root, "hyperlink").length,
    footnotes: wDescendants(root, "footnoteReference").length,
    endnotes: wDescendants(root, "endnoteReference").length,
    sections: sections.length,
    pageBreaks,
    lists: paragraphs.filter((p) => p.features.hasNumbering).length,
    comments,
    trackedChanges,
    embeddedObjects: wDescendants(root, "object").length,
    pagesFromMetadata,
    pagesEstimated: Math.max(1, Math.round(words / 450 + stats_extra(images, tIdx))),
  };

  if (trackedChanges > 0) warnings.push(`${trackedChanges} tracked change(s) found — formatting is applied, but accept/reject revisions in Word before finalizing.`);
  if (wDescendants(root, "txbxContent").length > 0) warnings.push("Text inside text boxes/shapes is preserved but not restyled.");
  const settingsPath = await pkg.relatedPart(REL_TYPES.settings);
  const settings = settingsPath ? await pkg.xmlIfExists(settingsPath) : null;
  const settingsRoot = settings?.documentElement as unknown as XmlElement | undefined;
  if (settingsRoot && wChild(settingsRoot, "documentProtection")) {
    const enf = getW(wChild(settingsRoot, "documentProtection"), "enforcement");
    if (enf === "1" || enf === "true") warnings.push("Document editing protection is enabled; Word may restrict editing of the result.");
  }
  const evenAndOddHeaders = !!(settingsRoot && onOff(wChild(settingsRoot, "evenAndOddHeaders")));

  // Body font: weighted dominant among normal paragraphs
  const sizeW = new Map<number, number>();
  const fontW = new Map<string, number>();
  for (const p of paragraphs) {
    if (p.detected.role !== "normal" && p.detected.role !== "list") continue;
    sizeW.set(p.features.fontSize, (sizeW.get(p.features.fontSize) ?? 0) + p.features.length);
    fontW.set(p.features.fontFamily, (fontW.get(p.features.fontFamily) ?? 0) + p.features.length);
  }
  const top = <T,>(m: Map<T, number>, d: T) => [...m.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? d;

  const t1 = typeof performance !== "undefined" ? performance.now() : Date.now();
  return {
    fileName,
    fileSize: bytes.length,
    paragraphs,
    tables,
    sections,
    stats,
    bodyFontSize: top(sizeW, 11),
    bodyFontFamily: top(fontW, "Calibri"),
    themeFonts: ctx.resolver.theme,
    stylesUsed: [...new Set(paragraphs.map((p) => p.styleName ?? "Normal"))],
    hasToc,
    evenAndOddHeaders,
    warnings,
    parseMs: Math.round(t1 - t0),
  };
}

function stats_extra(images: number, tables: number) {
  return images * 0.25 + tables * 0.3;
}
