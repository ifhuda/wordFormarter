import { CONTENT_TYPES, DocxPackage, REL_TYPES } from "../ooxml/package";
import { SECTPR_ORDER, SETTINGS_ORDER } from "../ooxml/order";
import {
  createW,
  getW,
  NS,
  parseXml,
  putW,
  removeWChildren,
  wChild,
  wChildren,
  type XmlElement,
} from "../ooxml/xml";
import type { FormattingTemplate, HeaderFooterSettings, PageNumberFormat } from "../template/types";
import { cmToTwips, PAPER_TWIPS } from "../template/units";

export function collectSectPrs(body: XmlElement, paragraphs: XmlElement[]): XmlElement[] {
  const out: XmlElement[] = [];
  for (const p of paragraphs) {
    const s = wChild(wChild(p, "pPr"), "sectPr");
    if (s) out.push(s);
  }
  const final = wChild(body, "sectPr");
  if (final) out.push(final);
  return out;
}

function pageDims(t: FormattingTemplate): { w: number; h: number } {
  if (t.page.paperSize === "Custom") {
    const w = cmToTwips(Math.min(t.page.width, t.page.height));
    const h = cmToTwips(Math.max(t.page.width, t.page.height));
    return { w, h };
  }
  return PAPER_TWIPS[t.page.paperSize];
}

export function sectionOrientation(sectPr: XmlElement): "portrait" | "landscape" {
  const pgSz = wChild(sectPr, "pgSz");
  const w = Number(getW(pgSz, "w") ?? 0);
  const h = Number(getW(pgSz, "h") ?? 1);
  return getW(pgSz, "orient") === "landscape" || w > h ? "landscape" : "portrait";
}

export function applyPageSetup(sectPrs: XmlElement[], t: FormattingTemplate): number {
  const mixed = new Set(sectPrs.map(sectionOrientation)).size > 1;
  const { w, h } = pageDims(t);
  for (const s of sectPrs) {
    const orient = t.page.keepMixedOrientation && mixed ? sectionOrientation(s) : t.page.orientation;
    const attrs: Record<string, string | number> =
      orient === "landscape" ? { w: h, h: w, orient: "landscape" } : { w, h };
    putW(s, "pgSz", attrs, SECTPR_ORDER);
    const m = t.page.margins;
    putW(
      s,
      "pgMar",
      {
        top: cmToTwips(m.top),
        right: cmToTwips(m.right),
        bottom: cmToTwips(m.bottom),
        left: cmToTwips(m.left),
        header: cmToTwips(t.page.headerDistance),
        footer: cmToTwips(t.page.footerDistance),
        gutter: cmToTwips(m.gutter),
      },
      SECTPR_ORDER,
    );
  }
  return sectPrs.length;
}

/* ------------------------------------------------------------------ */
/* Headers & footers                                                   */
/* ------------------------------------------------------------------ */

type Slot = "left" | "center" | "right";

function esc(s: string) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function textRun(s: string) {
  return `<w:r><w:t xml:space="preserve">${esc(s)}</w:t></w:r>`;
}
function field(instr: string, placeholder: string) {
  return `<w:fldSimple w:instr=" ${instr} \\* MERGEFORMAT "><w:r><w:rPr><w:noProof/></w:rPr><w:t>${placeholder}</w:t></w:r></w:fldSimple>`;
}

export function pageNumberXml(format: PageNumberFormat): string {
  switch (format) {
    case "n":
      return field("PAGE", "1");
    case "page-n":
      return textRun("Page ") + field("PAGE", "1");
    case "page-n-of-N":
      return textRun("Page ") + field("PAGE", "1") + textRun(" of ") + field("NUMPAGES", "1");
    case "n-of-N":
      return field("PAGE", "1") + textRun(" / ") + field("NUMPAGES", "1");
    case "dash-n-dash":
      return textRun("- ") + field("PAGE", "1") + textRun(" -");
  }
}

function mirror(a: Slot): Slot {
  return a === "left" ? "right" : a === "right" ? "left" : "center";
}

function partXml(
  kind: "hdr" | "ftr",
  styleId: string,
  slots: Record<Slot, string[]>,
  contentWidth: number,
): string {
  const body: string[] = [];
  const hasCenter = slots.center.length > 0;
  const hasRight = slots.right.length > 0;
  body.push(slots.left.join(textRun("   ")));
  if (hasCenter || hasRight) body.push("<w:r><w:tab/></w:r>");
  body.push(slots.center.join(textRun("   ")));
  if (hasRight) body.push("<w:r><w:tab/></w:r>" + slots.right.join(textRun("   ")));
  const center = Math.round(contentWidth / 2);
  const tabs =
    `<w:tabs>` +
    // clear Word's default Letter-sized header tab stops so ours win
    (center !== 4680 ? `<w:tab w:val="clear" w:pos="4680"/>` : "") +
    (contentWidth !== 9360 ? `<w:tab w:val="clear" w:pos="9360"/>` : "") +
    `<w:tab w:val="center" w:pos="${center}"/><w:tab w:val="right" w:pos="${contentWidth}"/></w:tabs>`;
  const root = kind === "hdr" ? "w:hdr" : "w:ftr";
  return (
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<${root} xmlns:w="${NS.w}" xmlns:r="${NS.r}"><w:p><w:pPr><w:pStyle w:val="${styleId}"/>${tabs}</w:pPr>${body.join("")}</w:p></${root}>`
  );
}

function slotsFor(
  kind: "header" | "footer",
  hf: HeaderFooterSettings,
  even: boolean,
): Record<Slot, string[]> {
  const slots: Record<Slot, string[]> = { left: [], center: [], right: [] };
  const text = kind === "header" ? hf.headerText : hf.footerText;
  const textAlign = kind === "header" ? hf.headerAlignment : hf.footerAlignment;
  if (text.trim()) slots[even ? mirror(textAlign) : textAlign].push(textRun(text));
  if (hf.pageNumber.enabled && hf.pageNumber.position === kind) {
    const a = even ? mirror(hf.pageNumber.alignment) : hf.pageNumber.alignment;
    slots[a].push(pageNumberXml(hf.pageNumber.format));
  }
  return slots;
}

export interface HeaderFooterResult {
  partsCreated: string[];
}

export async function applyHeaderFooter(
  pkg: DocxPackage,
  sectPrs: XmlElement[],
  t: FormattingTemplate,
  styleIds: { header: string; footer: string },
): Promise<HeaderFooterResult> {
  const hf = t.headerFooter;
  const result: HeaderFooterResult = { partsCreated: [] };
  if (hf.mode !== "replace" || sectPrs.length === 0) return result;

  const { w, h } = pageDims(t);
  const make = async (kind: "header" | "footer", variant: "default" | "first" | "even") => {
    const dims = sectionOrientation(sectPrs[0]) === "landscape" && !t.page.keepMixedOrientation ? { w: h, h: w } : { w, h };
    const contentWidth = Math.max(1440, dims.w - cmToTwips(t.page.margins.left) - cmToTwips(t.page.margins.right) - cmToTwips(t.page.margins.gutter));
    const slots: Record<Slot, string[]> =
      variant === "first" ? { left: [], center: [], right: [] } : slotsFor(kind, hf, variant === "even");
    const xml = partXml(kind === "header" ? "hdr" : "ftr", kind === "header" ? styleIds.header : styleIds.footer, slots, contentWidth);
    const path = pkg.uniquePartName("word", `swf_${kind}`, "xml");
    pkg.setXml(path, parseXml(xml, path));
    await pkg.ensureContentTypeOverride(path, kind === "header" ? CONTENT_TYPES.header : CONTENT_TYPES.footer);
    const rId = await pkg.addRelationship(pkg.mainPart, kind === "header" ? REL_TYPES.header : REL_TYPES.footer, path.replace(/^word\//, ""));
    result.partsCreated.push(path);
    return rId;
  };

  const variants: Array<"default" | "first" | "even"> = ["default"];
  if (hf.differentOddEven) variants.push("even");
  const refs: Array<{ kind: "header" | "footer"; type: string; id: string }> = [];
  for (const v of variants) {
    refs.push({ kind: "header", type: v, id: await make("header", v) });
    refs.push({ kind: "footer", type: v, id: await make("footer", v) });
  }
  const firstRefs: typeof refs = [];
  if (hf.differentFirstPage) {
    firstRefs.push({ kind: "header", type: "first", id: await make("header", "first") });
    firstRefs.push({ kind: "footer", type: "first", id: await make("footer", "first") });
  }

  sectPrs.forEach((s, i) => {
    removeWChildren(s, ["headerReference", "footerReference", "titlePg"]);
    const list = i === 0 ? [...refs, ...firstRefs] : refs;
    // Insert references at the start (they come first in sectPr)
    const anchor = s.firstChild;
    for (const r of list) {
      const el = createW(s.ownerDocument as never, r.kind === "header" ? "headerReference" : "footerReference", { type: r.type });
      el.setAttributeNS(NS.r, "r:id", r.id);
      s.insertBefore(el, anchor);
    }
    if (i === 0 && hf.differentFirstPage) putW(s, "titlePg", {}, SECTPR_ORDER);
  });
  return result;
}

export async function updateSettings(
  pkg: DocxPackage,
  opts: { evenAndOddHeaders?: boolean; updateFields?: boolean },
): Promise<void> {
  const path = await pkg.relatedPart(REL_TYPES.settings);
  if (!path || !pkg.has(path)) return;
  const doc = await pkg.xml(path);
  const root = doc.documentElement as unknown as XmlElement;
  if (opts.evenAndOddHeaders !== undefined) {
    if (opts.evenAndOddHeaders) putW(root, "evenAndOddHeaders", {}, SETTINGS_ORDER);
    else removeWChildren(root, ["evenAndOddHeaders"]);
  }
  if (opts.updateFields) putW(root, "updateFields", { val: "true" }, SETTINGS_ORDER);
  pkg.setXml(path, doc);
}

export { wChildren };
