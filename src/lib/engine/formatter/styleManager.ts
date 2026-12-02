import { CONTENT_TYPES, DocxPackage, REL_TYPES } from "../ooxml/package";
import { DOCDEFAULTS_ORDER, PPR_ORDER, RPR_ORDER, STYLE_ORDER, STYLES_ROOT_ORDER } from "../ooxml/order";
import {
  createW,
  ensureW,
  getW,
  insertOrdered,
  NS,
  parseXml,
  putW,
  removeW,
  removeWChildren,
  wChild,
  wChildren,
  type XmlDocument,
  type XmlElement,
} from "../ooxml/xml";
import type { ElementKey, FormattingTemplate, TextStyle } from "../template/types";
import { ptToHalfPoints } from "../template/units";
import { writeParagraphProps, writeRunProps } from "./props";

interface BuiltinDef {
  name: string; // w:name (built-in, lower case)
  id: string; // preferred styleId
  uiPriority: number;
}

export const BUILTIN: Record<ElementKey | "header" | "footer" | "tableText", BuiltinDef> = {
  title: { name: "Title", id: "Title", uiPriority: 10 },
  subtitle: { name: "Subtitle", id: "Subtitle", uiPriority: 11 },
  heading1: { name: "heading 1", id: "Heading1", uiPriority: 9 },
  heading2: { name: "heading 2", id: "Heading2", uiPriority: 9 },
  heading3: { name: "heading 3", id: "Heading3", uiPriority: 9 },
  heading4: { name: "heading 4", id: "Heading4", uiPriority: 9 },
  heading5: { name: "heading 5", id: "Heading5", uiPriority: 9 },
  heading6: { name: "heading 6", id: "Heading6", uiPriority: 9 },
  normal: { name: "Normal", id: "Normal", uiPriority: 0 },
  caption: { name: "caption", id: "Caption", uiPriority: 35 },
  list: { name: "List Paragraph", id: "ListParagraph", uiPriority: 34 },
  header: { name: "header", id: "Header", uiPriority: 99 },
  footer: { name: "footer", id: "Footer", uiPriority: 99 },
  tableText: { name: "Table Text (SWF)", id: "SWFTableText", uiPriority: 40 },
};

const STYLES_SKELETON = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="${NS.w}" xmlns:r="${NS.r}"><w:docDefaults><w:rPrDefault><w:rPr/></w:rPrDefault><w:pPrDefault><w:pPr/></w:pPrDefault></w:docDefaults></w:styles>`;

export class StyleManager {
  root: XmlElement;
  normalId = "Normal";
  updated: string[] = [];

  private constructor(
    public doc: XmlDocument,
    public path: string,
  ) {
    this.root = doc.documentElement as unknown as XmlElement;
  }

  static async open(pkg: DocxPackage): Promise<StyleManager> {
    let path = await pkg.relatedPart(REL_TYPES.styles);
    let doc: XmlDocument;
    if (path && pkg.has(path)) {
      doc = await pkg.xml(path);
    } else {
      path = "word/styles.xml";
      doc = parseXml(STYLES_SKELETON);
      await pkg.addRelationship(pkg.mainPart, REL_TYPES.styles, "styles.xml");
      await pkg.ensureContentTypeOverride(path, CONTENT_TYPES.styles);
    }
    pkg.setXml(path, doc);
    const sm = new StyleManager(doc, path);
    sm.normalId = sm.ensure("normal");
    return sm;
  }

  styles(): XmlElement[] {
    return wChildren(this.root, "style");
  }

  findById(id: string): XmlElement | null {
    return this.styles().find((s) => getW(s, "styleId") === id) ?? null;
  }

  findByName(name: string, type = "paragraph"): XmlElement | null {
    const n = name.toLowerCase();
    return (
      this.styles().find(
        (s) => (getW(s, "type") ?? "paragraph") === type && (getW(wChild(s, "name"), "val") ?? "").toLowerCase() === n,
      ) ?? null
    );
  }

  /** Return the styleId for a built-in role, creating the style if needed. */
  ensure(key: keyof typeof BUILTIN): string {
    const def = BUILTIN[key];
    let el: XmlElement | null = null;
    if (key === "normal") {
      el =
        this.styles().find((s) => getW(s, "type") === "paragraph" && (getW(s, "default") === "1" || getW(s, "default") === "true")) ??
        this.findByName("normal");
    } else {
      el = this.findByName(def.name);
    }
    if (el) return getW(el, "styleId") ?? def.id;

    let id = def.id;
    let n = 1;
    while (this.findById(id)) id = `${def.id}${++n}`;
    const doc = this.doc;
    el = createW(doc, "style", { type: "paragraph", styleId: id });
    if (key === "normal") el.setAttributeNS(NS.w, "w:default", "1");
    el.appendChild(createW(doc, "name", { val: def.name }));
    if (key !== "normal") {
      el.appendChild(createW(doc, "basedOn", { val: this.normalId }));
      el.appendChild(createW(doc, "next", { val: this.normalId }));
    }
    el.appendChild(createW(doc, "uiPriority", { val: def.uiPriority }));
    if (key === "header" || key === "footer") el.appendChild(createW(doc, "unhideWhenUsed"));
    el.appendChild(createW(doc, "qFormat"));
    insertOrdered(this.root, el, STYLES_ROOT_ORDER);
    return id;
  }

  /** Write template properties into a style definition. */
  writeStyle(id: string, s: TextStyle, opts: { outlineLevel?: number | null; keepNumbering?: boolean } = {}): void {
    const el = this.findById(id);
    if (!el) return;
    const pPr = ensureW(el, "pPr", STYLE_ORDER);
    writeParagraphProps(pPr, s, { outlineLevel: opts.outlineLevel });
    // Decorative borders/shading from built-in Title/Heading styles fight the template look.
    if (id !== this.normalId) removeWChildren(pPr, ["pBdr", "shd"]);
    const rPr = ensureW(el, "rPr", STYLE_ORDER);
    writeRunProps(rPr, s);
    // Built-in heading styles often carry a theme colour / theme font – those were replaced above.
    this.updated.push(getW(wChild(el, "name"), "val") ?? id);
  }

  /** Make the linked character style ("Heading 1 Char") look like its paragraph style. */
  syncLinkedCharStyle(paraId: string, s: TextStyle): void {
    const para = this.findById(paraId);
    const link = getW(wChild(para, "link"), "val");
    if (!link) return;
    const ch = this.findById(link);
    if (!ch || getW(ch, "type") !== "character") return;
    writeRunProps(ensureW(ch, "rPr", STYLE_ORDER), s);
  }

  setDocDefaults(font: string, size: number): void {
    const dd = this.ensureDocDefaults();
    const rPrDefault = ensureW(dd, "rPrDefault", DOCDEFAULTS_ORDER);
    const rPr = ensureW(rPrDefault, "rPr", ["rPr"]);
    const rFonts = putW(rPr, "rFonts", { ascii: font, hAnsi: font, cs: font }, RPR_ORDER);
    // keep east-asian theme if present in original? Simpler: explicit Latin fonts, leave eastAsia to Word.
    removeW(rFonts, "asciiTheme");
    putW(rPr, "sz", { val: ptToHalfPoints(size) }, RPR_ORDER);
    putW(rPr, "szCs", { val: ptToHalfPoints(size) }, RPR_ORDER);
  }

  private ensureDocDefaults(): XmlElement {
    const dd = wChild(this.root, "docDefaults");
    if (dd) return dd;
    const el = createW(this.doc, "docDefaults");
    this.root.insertBefore(el, this.root.firstChild);
    return el;
  }

  /** Update only the font family of a style (TOC entries, footnotes...) */
  setFontOnly(name: string, font: string): boolean {
    const el = this.findByName(name);
    if (!el) return false;
    const rPr = ensureW(el, "rPr", STYLE_ORDER);
    putW(rPr, "rFonts", { ascii: font, hAnsi: font, cs: font }, RPR_ORDER);
    return true;
  }

  setFontAndSize(id: string, font: string, size: number): void {
    const el = this.findById(id);
    if (!el) return;
    const rPr = ensureW(el, "rPr", STYLE_ORDER);
    putW(rPr, "rFonts", { ascii: font, hAnsi: font, cs: font }, RPR_ORDER);
    putW(rPr, "sz", { val: ptToHalfPoints(size) }, RPR_ORDER);
    putW(rPr, "szCs", { val: ptToHalfPoints(size) }, RPR_ORDER);
  }

  /** Clear first-line indent and spacing inherited from Normal (header/footer/table text). */
  setCompactParagraph(id: string, alignment?: string): void {
    const el = this.findById(id);
    if (!el) return;
    const pPr = ensureW(el, "pPr", STYLE_ORDER);
    putW(pPr, "spacing", { before: 0, after: 0, line: 240, lineRule: "auto" }, PPR_ORDER);
    putW(pPr, "ind", { left: 0, right: 0, firstLine: 0 }, PPR_ORDER);
    if (alignment) putW(pPr, "jc", { val: alignment }, PPR_ORDER);
  }

  setNumbering(id: string, numId: string | null, ilvl: number): void {
    const el = this.findById(id);
    if (!el) return;
    const pPr = ensureW(el, "pPr", STYLE_ORDER);
    const existing = wChild(pPr, "numPr");
    if (existing) pPr.removeChild(existing);
    if (numId === null) return;
    const numPr = createW(this.doc, "numPr");
    numPr.appendChild(createW(this.doc, "ilvl", { val: ilvl }));
    numPr.appendChild(createW(this.doc, "numId", { val: numId }));
    insertOrdered(pPr, numPr, PPR_ORDER);
  }

  hasNumbering(id: string): boolean {
    return !!wChild(wChild(this.findById(id), "pPr"), "numPr");
  }

  applyTemplate(t: FormattingTemplate): Record<ElementKey | "tableText", string> {
    this.setDocDefaults(t.styles.normal.fontFamily, t.styles.normal.fontSize);
    const ids = {} as Record<ElementKey | "tableText", string>;
    const keys: ElementKey[] = ["normal", "title", "subtitle", "heading1", "heading2", "heading3", "heading4", "heading5", "heading6", "caption", "list"];
    for (const k of keys) {
      ids[k] = this.ensure(k);
      const lvl = /^heading(\d)$/.exec(k);
      this.writeStyle(ids[k], t.styles[k], { outlineLevel: lvl ? Number(lvl[1]) - 1 : null });
      if (k !== "normal") this.syncLinkedCharStyle(ids[k], t.styles[k]);
    }
    // TOC / footnotes / endnotes follow the body font family
    const font = t.styles.normal.fontFamily;
    for (let i = 1; i <= 9; i++) this.setFontOnly(`toc ${i}`, font);
    this.setFontOnly("footnote text", font);
    this.setFontOnly("endnote text", font);
    this.setFontOnly("table of figures", font);

    ids.tableText = this.ensure("tableText");
    return ids;
  }
}
