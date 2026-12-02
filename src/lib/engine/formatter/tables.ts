import { BORDER_ORDER, CELLMAR_ORDER, PPR_ORDER, RPR_ORDER, TBLPR_ORDER, TCPR_ORDER, TRPR_ORDER } from "../ooxml/order";
import { createW, ensureW, getW, putW, removeWChildren, wChild, wChildren, wDescendants, ownerDoc, type XmlElement } from "../ooxml/xml";
import { paragraphRuns } from "../ooxml/walk";
import type { TableSettings } from "../template/types";
import { cmToTwips } from "../template/units";
import { cleanRunProps, ensurePPr, ensureRPr, normalizeHex, removeIfEmpty, type RunCleanOptions } from "./props";

function ensureTblPr(tbl: XmlElement): XmlElement {
  const ex = wChild(tbl, "tblPr");
  if (ex) return ex;
  const el = createW(ownerDoc(tbl), "tblPr");
  tbl.insertBefore(el, tbl.firstChild);
  return el;
}

function ensureFirstChild(parent: XmlElement, name: string): XmlElement {
  const ex = wChild(parent, name);
  if (ex) return ex;
  const el = createW(ownerDoc(parent), name);
  parent.insertBefore(el, parent.firstChild);
  return el;
}

function borders(t: TableSettings): Record<string, { val: string; sz?: number; color?: string }> {
  const line = { val: "single", sz: Math.max(2, Math.round(t.borderWidth * 8)), color: normalizeHex(t.borderColor) };
  const none = { val: "nil" };
  const all = ["top", "left", "bottom", "right", "insideH", "insideV"];
  const on: string[] =
    t.border === "all" ? all : t.border === "horizontal" ? ["top", "bottom", "insideH"] : t.border === "outer" ? ["top", "left", "bottom", "right"] : [];
  return Object.fromEntries(all.map((k) => [k, on.includes(k) ? line : none]));
}

export interface TableResult {
  tables: number;
}

export function formatTable(
  tbl: XmlElement,
  t: TableSettings,
  tableTextStyleId: string,
  cleanOpts: RunCleanOptions,
  normalLikeStyles: Set<string | null>,
): void {
  const tblPr = ensureTblPr(tbl);

  if (t.width === "full") putW(tblPr, "tblW", { w: 5000, type: "pct" }, TBLPR_ORDER);
  else if (t.width === "auto") putW(tblPr, "tblW", { w: 0, type: "auto" }, TBLPR_ORDER);
  putW(tblPr, "jc", { val: t.alignment }, TBLPR_ORDER);
  if (t.alignment !== "left") removeWChildren(tblPr, ["tblInd"]);

  if (t.border !== "preserve") {
    const b = borders(t);
    const tb = createW(ownerDoc(tbl), "tblBorders");
    for (const side of BORDER_ORDER) {
      if (!b[side]) continue;
      const attrs: Record<string, string | number> = { val: b[side].val };
      if (b[side].sz) Object.assign(attrs, { sz: b[side].sz!, space: 0, color: b[side].color! });
      tb.appendChild(createW(ownerDoc(tbl), side, attrs));
    }
    const ex = wChild(tblPr, "tblBorders");
    if (ex) tblPr.replaceChild(tb, ex);
    else {
      // insert in schema position
      putW(tblPr, "tblBorders", {}, TBLPR_ORDER);
      tblPr.replaceChild(tb, wChild(tblPr, "tblBorders")!);
    }
  }

  if (t.cellPadding > 0) {
    const lr = cmToTwips(t.cellPadding);
    const tb = Math.round(lr / 2);
    const mar = createW(ownerDoc(tbl), "tblCellMar");
    for (const side of CELLMAR_ORDER) {
      if (side === "start" || side === "end") continue;
      mar.appendChild(createW(ownerDoc(tbl), side, { w: side === "left" || side === "right" ? lr : tb, type: "dxa" }));
    }
    putW(tblPr, "tblCellMar", {}, TBLPR_ORDER);
    tblPr.replaceChild(mar, wChild(tblPr, "tblCellMar")!);
  }

  const rows = wChildren(tbl, "tr");
  rows.forEach((tr, ri) => {
    const isHeader = ri === 0 && rows.length >= 2;
    if (isHeader && t.repeatHeaderRow) {
      const trPr = wChild(tr, "trPr") ?? (() => {
        const el = createW(ownerDoc(tr), "trPr");
        const tblPrEx = wChild(tr, "tblPrEx");
        tr.insertBefore(el, tblPrEx ? tblPrEx.nextSibling : tr.firstChild);
        return el;
      })();
      putW(trPr, "tblHeader", {}, TRPR_ORDER);
    }
    for (const tc of wChildren(tr, "tc")) {
      const tcPr = ensureFirstChild(tc, "tcPr");
      if (t.border !== "preserve") removeWChildren(tcPr, ["tcBorders"]);
      if (isHeader && t.headerBackground) {
        putW(tcPr, "shd", { val: "clear", color: "auto", fill: normalizeHex(t.headerBackground) }, TCPR_ORDER);
      }
      // Paragraphs directly in this cell (nested tables are handled on their own)
      for (const p of wChildren(tc, "p")) {
        const pPr = ensurePPr(p);
        const curId = getW(wChild(pPr, "pStyle"), "val");
        if (normalLikeStyles.has(curId || null)) putW(pPr, "pStyle", { val: tableTextStyleId }, PPR_ORDER);
        if (t.compactSpacing) removeWChildren(pPr, ["spacing", "ind", "contextualSpacing"]);
        removeIfEmpty(pPr);
        cleanRunProps(wChild(wChild(p, "pPr"), "rPr"), cleanOpts);
        for (const r of paragraphRuns(p)) {
          const rPr = wChild(r, "rPr");
          cleanRunProps(rPr, cleanOpts);
          removeIfEmpty(rPr);
          if (isHeader) {
            const rp = ensureRPr(r);
            if (t.headerBold) putW(rp, "b", {}, RPR_ORDER);
            if (t.headerTextColor) putW(rp, "color", { val: normalizeHex(t.headerTextColor) }, RPR_ORDER);
          }
        }
      }
    }
  });
}

/** All tables in the body including nested ones. */
export function allTables(body: XmlElement): XmlElement[] {
  return wDescendants(body, "tbl");
}

export { ensureW };
