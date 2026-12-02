import { DocxPackage } from "../ooxml/package";
import { PPR_ORDER } from "../ooxml/order";
import { descendantsNS, getW, NS, onOff, putW, removeWChildren, textContent, wChild, wDescendants, type XmlElement } from "../ooxml/xml";
import { paragraphRuns, walkBody } from "../ooxml/walk";
import { loadContext, computeFeatures } from "../parser/parse";
import type { BlockRole, RoleAssignments } from "../types";
import { headingLevelOf } from "../types";
import type { ElementKey, FormattingTemplate } from "../template/types";
import { cleanRunProps, ensurePPr, removeIfEmpty, setPStyle, type RunCleanOptions } from "./props";
import { StyleManager } from "./styleManager";
import { allTables, formatTable } from "./tables";
import { applyHeaderFooter, applyPageSetup, collectSectPrs, updateSettings } from "./page";
import { applyListSettings, createHeadingNumbering } from "./numbering";

export interface IntegrityCheck {
  name: string;
  before: number | string;
  after: number | string;
  ok: boolean;
}

export interface ApplyReport {
  paragraphsRestyled: number;
  headingsByLevel: Record<string, number>;
  rolesApplied: Partial<Record<BlockRole, number>>;
  directPropsRemoved: number;
  runsCleaned: number;
  tablesFormatted: number;
  sectionsUpdated: number;
  headerFooterParts: string[];
  listLevelsAdjusted: number;
  preservedAlignments: number;
  stylesUpdated: string[];
  warnings: string[];
  integrity: { ok: boolean; checks: IntegrityCheck[] };
  durationMs: number;
}

export class IntegrityError extends Error {
  constructor(public checks: IntegrityCheck[]) {
    super("Integrity check failed: " + checks.filter((c) => !c.ok).map((c) => c.name).join(", "));
  }
}

const ROLE_TO_KEY: Partial<Record<BlockRole, ElementKey>> = {
  title: "title",
  subtitle: "subtitle",
  heading1: "heading1",
  heading2: "heading2",
  heading3: "heading3",
  heading4: "heading4",
  heading5: "heading5",
  heading6: "heading6",
  normal: "normal",
  caption: "caption",
  list: "list",
};

const WP_NS = "http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing";

function snapshot(root: XmlElement) {
  const text = wDescendants(root, "t").map(textContent).join("");
  return {
    text,
    paragraphs: wDescendants(root, "p").length,
    tables: wDescendants(root, "tbl").length,
    rows: wDescendants(root, "tr").length,
    images: descendantsNS(root, WP_NS, "inline").length + descendantsNS(root, WP_NS, "anchor").length + wDescendants(root, "pict").length,
    hyperlinks: wDescendants(root, "hyperlink").length,
    footnotes: wDescendants(root, "footnoteReference").length + wDescendants(root, "endnoteReference").length,
    sections: wDescendants(root, "sectPr").length,
    pageBreaks: wDescendants(root, "br").filter((b) => getW(b, "type") === "page").length,
    fields: wDescendants(root, "fldChar").length + wDescendants(root, "fldSimple").length,
    bookmarks: wDescendants(root, "bookmarkStart").length,
    objects: wDescendants(root, "object").length,
    numbered: wDescendants(root, "numPr").length,
  };
}

function compare(a: ReturnType<typeof snapshot>, b: ReturnType<typeof snapshot>, allowNumberingChange: boolean): IntegrityCheck[] {
  const checks: IntegrityCheck[] = [
    { name: "Text content", before: a.text.length, after: b.text.length, ok: a.text === b.text },
    { name: "Paragraph count & order", before: a.paragraphs, after: b.paragraphs, ok: a.paragraphs === b.paragraphs },
    { name: "Tables", before: a.tables, after: b.tables, ok: a.tables === b.tables },
    { name: "Table rows", before: a.rows, after: b.rows, ok: a.rows === b.rows },
    { name: "Images & shapes", before: a.images, after: b.images, ok: a.images === b.images },
    { name: "Hyperlinks", before: a.hyperlinks, after: b.hyperlinks, ok: a.hyperlinks === b.hyperlinks },
    { name: "Footnotes & endnotes", before: a.footnotes, after: b.footnotes, ok: a.footnotes === b.footnotes },
    { name: "Section breaks", before: a.sections, after: b.sections, ok: a.sections === b.sections },
    { name: "Page breaks", before: a.pageBreaks, after: b.pageBreaks, ok: a.pageBreaks === b.pageBreaks },
    { name: "Fields (TOC, page refs)", before: a.fields, after: b.fields, ok: a.fields === b.fields },
    { name: "Bookmarks / cross-refs", before: a.bookmarks, after: b.bookmarks, ok: a.bookmarks === b.bookmarks },
    { name: "Embedded objects", before: a.objects, after: b.objects, ok: a.objects === b.objects },
  ];
  if (!allowNumberingChange) checks.push({ name: "List numbering", before: a.numbered, after: b.numbered, ok: a.numbered === b.numbered });
  return checks;
}

/**
 * Apply a template + role assignments to a COPY of the document.
 * The input buffer is never mutated.
 */
export async function applyFormatting(
  input: ArrayBuffer | Uint8Array,
  roles: RoleAssignments,
  t: FormattingTemplate,
): Promise<{ bytes: Uint8Array; report: ApplyReport }> {
  const t0 = typeof performance !== "undefined" ? performance.now() : Date.now();
  const copy = input instanceof Uint8Array ? input.slice() : new Uint8Array(input.slice(0));
  const pkg = await DocxPackage.load(copy);
  const ctx = await loadContext(pkg);
  const docXml = await pkg.xml(pkg.mainPart);
  pkg.setXml(pkg.mainPart, docXml);
  const root = docXml.documentElement as unknown as XmlElement;
  const before = snapshot(root);

  const report: ApplyReport = {
    paragraphsRestyled: 0,
    headingsByLevel: {},
    rolesApplied: {},
    directPropsRemoved: 0,
    runsCleaned: 0,
    tablesFormatted: 0,
    sectionsUpdated: 0,
    headerFooterParts: [],
    listLevelsAdjusted: 0,
    preservedAlignments: 0,
    stylesUpdated: [],
    warnings: [],
    integrity: { ok: true, checks: [] },
    durationMs: 0,
  };

  /* ---------- Styles ---------- */
  const sm = await StyleManager.open(pkg);
  const ids = sm.applyTemplate(t);
  const headingIds = [ids.heading1, ids.heading2, ids.heading3, ids.heading4, ids.heading5, ids.heading6];
  const linkedCharStyles = ctx.resolver.linkedCharStyles();

  // table text style
  sm.setFontAndSize(ids.tableText, t.table.fontFamily, t.table.fontSize);
  if (t.table.compactSpacing) sm.setCompactParagraph(ids.tableText);
  else {
    const el = sm.findById(ids.tableText);
    if (el) putW(wChild(el, "pPr") ?? el, "ind", { left: 0, right: 0, firstLine: 0 }, PPR_ORDER);
  }

  /* ---------- Heading numbering ---------- */
  const hn = t.list.headingNumbering;
  let headingNumId: string | null = null;
  if (hn === "decimal") {
    headingNumId = await createHeadingNumbering(pkg, headingIds);
    headingIds.forEach((id, i) => sm.setNumbering(id, headingNumId, i));
  } else if (hn === "none") {
    headingIds.forEach((id) => sm.setNumbering(id, null, 0));
  }

  /* ---------- Body paragraphs ---------- */
  const items = walkBody(ctx.body);
  const paragraphs = items.filter((i) => i.kind === "p");
  let manualNumberedHeadings = 0;

  paragraphs.forEach((item, idx) => {
    const p = item.el;
    const role: BlockRole = roles[idx] ?? "normal";
    report.rolesApplied[role] = (report.rolesApplied[role] ?? 0) + 1;
    if (role === "toc") return;

    const { features } = computeFeatures(p, ctx, false);
    const pPr = ensurePPr(p);
    const hasNumPr = !!wChild(pPr, "numPr");
    const key = ROLE_TO_KEY[role];
    const isHeadingLike = role === "title" || role === "subtitle" || role === "caption" || headingLevelOf(role) !== null;
    const clean: RunCleanOptions = {
      stripEmphasis: isHeadingLike || (role === "normal" && !t.options.keepEmphasis),
      stripColor: isHeadingLike ? "all" : "black-only",
      linkedCharStyles,
    };
    if (!t.options.clearDirectFormatting) {
      clean.stripEmphasis = false;
      clean.stripColor = "none";
    }

    if (role === "figure") {
      if (t.options.figureAlignment === "center") {
        removeWChildren(pPr, ["ind", "jc"]);
        putW(pPr, "ind", { left: 0, right: 0, firstLine: 0 }, PPR_ORDER);
        putW(pPr, "jc", { val: "center" }, PPR_ORDER);
        if (!wChild(pPr, "keepNext")) putW(pPr, "keepNext", {}, PPR_ORDER);
      }
      removeIfEmpty(pPr);
      return;
    }

    if (role === "empty") {
      setPStyle(pPr, null);
      removeWChildren(pPr, ["spacing", "ind", "jc", "outlineLvl"]);
      if (t.options.clearDirectFormatting) {
        report.directPropsRemoved += cleanRunProps(wChild(pPr, "rPr"), clean);
        for (const r of paragraphRuns(p)) report.directPropsRemoved += cleanRunProps(wChild(r, "rPr"), clean);
      }
      removeIfEmpty(wChild(pPr, "rPr"));
      removeIfEmpty(pPr);
      return;
    }

    if (!key) return;
    report.paragraphsRestyled++;

    if (role === "list") {
      const cur = getW(wChild(pPr, "pStyle"), "val");
      const curKind = ctx.resolver.kind(cur);
      if (!cur || curKind === "normal" || curKind === "other" || curKind === "heading") setPStyle(pPr, ids.list);
      removeWChildren(pPr, ["spacing", "contextualSpacing", "jc"]);
      if (t.list.indentPerLevel > 0 && hasNumPr) removeWChildren(pPr, ["ind"]);
    } else {
      // Paragraph style for the role (Normal is implicit)
      setPStyle(pPr, role === "normal" ? null : ids[key]);

      // Strip direct paragraph formatting the template controls
      const jc = getW(wChild(pPr, "jc"), "val");
      const keepAlign =
        role === "normal" &&
        t.options.preserveCenteredShortParagraphs &&
        (jc === "center" || jc === "right" || jc === "end") &&
        features.length > 0 &&
        features.length <= 120;
      if (keepAlign) report.preservedAlignments++;
      const strip = ["spacing", "contextualSpacing", "outlineLvl", "keepNext", "keepLines", "widowControl"];
      if (!keepAlign) strip.push("jc");
      if (!hasNumPr) strip.push("ind");
      report.directPropsRemoved += removeWChildren(pPr, strip);
      // Keep explicit page breaks before (preserve pagination), drop "off" values
      const pbb = wChild(pPr, "pageBreakBefore");
      if (pbb && onOff(pbb) === false) pPr.removeChild(pbb);

      const lvl = headingLevelOf(role);
      if (lvl) {
        report.headingsByLevel[`H${lvl}`] = (report.headingsByLevel[`H${lvl}`] ?? 0) + 1;
        if (features.pattern) manualNumberedHeadings++;
        if (hn !== "preserve" && hasNumPr) removeWChildren(pPr, ["numPr", "ind"]);
      } else if (hasNumPr && (role === "title" || role === "subtitle" || role === "caption")) {
        // keep numbering – it is content
      }
    }

    if (t.options.clearDirectFormatting || clean.stripEmphasis) {
      report.directPropsRemoved += cleanRunProps(wChild(pPr, "rPr"), clean);
      removeIfEmpty(wChild(pPr, "rPr"));
      for (const r of paragraphRuns(p)) {
        const rPr = wChild(r, "rPr");
        const n = cleanRunProps(rPr, clean);
        if (n > 0) report.runsCleaned++;
        report.directPropsRemoved += n;
        removeIfEmpty(rPr);
      }
    }
    removeIfEmpty(pPr);
  });

  if (hn === "decimal" && manualNumberedHeadings > 0) {
    report.warnings.push(
      `${manualNumberedHeadings} heading(s) already contain typed numbers (e.g. "1.1"). Automatic heading numbering will show both numbers — remove the typed numbers in Word or set heading numbering to "Preserve".`,
    );
  }

  /* ---------- Tables ---------- */
  if (t.table.enabled) {
    const normalLike = new Set<string | null>([null, ids.normal, ids.tableText]);
    for (const s of ctx.resolver.styles.values()) {
      if (s.type === "paragraph" && ctx.resolver.kind(s.id) === "other") normalLike.add(s.id);
    }
    const cleanOpts: RunCleanOptions = {
      stripEmphasis: false,
      stripColor: t.options.clearDirectFormatting ? "black-only" : "none",
      linkedCharStyles,
    };
    for (const tbl of allTables(ctx.body)) {
      formatTable(tbl, t.table, ids.tableText, cleanOpts, normalLike);
      report.tablesFormatted++;
    }
  }

  /* ---------- Sections, headers, footers ---------- */
  const sectPrs = collectSectPrs(ctx.body, paragraphs.map((p) => p.el));
  report.sectionsUpdated = applyPageSetup(sectPrs, t);
  if (t.headerFooter.mode === "replace") {
    const headerId = sm.ensure("header");
    const footerId = sm.ensure("footer");
    for (const id of [headerId, footerId]) {
      sm.setFontAndSize(id, t.styles.normal.fontFamily, t.headerFooter.fontSize);
      sm.setCompactParagraph(id);
    }
    const r = await applyHeaderFooter(pkg, sectPrs, t, { header: headerId, footer: footerId });
    report.headerFooterParts = r.partsCreated;
  }
  const hasToc = items.some((i) => i.tocSdt) || wDescendants(root, "instrText").some((e) => /\bTOC\b/.test(textContent(e)));
  await updateSettings(pkg, {
    evenAndOddHeaders: t.headerFooter.mode === "replace" ? t.headerFooter.differentOddEven : undefined,
    updateFields: t.options.updateFieldsOnOpen && (hasToc || hn === "decimal"),
  });
  if (hasToc) report.warnings.push("The document has a Table of Contents. Word will offer to update fields on open so page numbers match the new layout.");

  /* ---------- Lists ---------- */
  report.listLevelsAdjusted = await applyListSettings(pkg, t.list, new Set(headingIds));

  report.stylesUpdated = sm.updated;

  /* ---------- Integrity ---------- */
  const after = snapshot(root);
  const checks = compare(before, after, hn !== "preserve");
  report.integrity = { ok: checks.every((c) => c.ok), checks };
  if (!report.integrity.ok) throw new IntegrityError(checks);

  const bytes = await pkg.save();
  // Re-open to be sure the archive and XML are readable
  const verify = await DocxPackage.load(bytes);
  await verify.xml(verify.mainPart);

  report.durationMs = Math.round((typeof performance !== "undefined" ? performance.now() : Date.now()) - t0);
  return { bytes, report };
}

export { NS };
