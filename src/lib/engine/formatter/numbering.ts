import { CONTENT_TYPES, DocxPackage, REL_TYPES } from "../ooxml/package";
import { LVL_ORDER, PPR_ORDER, RPR_ORDER } from "../ooxml/order";
import {
  createW,
  ensureW,
  getW,
  NS,
  parseXml,
  putW,
  wChild,
  wChildren,
  type XmlDocument,
  type XmlElement,
} from "../ooxml/xml";
import type { ListSettings } from "../template/types";
import { cmToTwips } from "../template/units";

const BULLET_FONT: Record<string, string> = {
  "•": "Arial",
  "◦": "Arial",
  "▪": "Arial",
  "–": "Arial",
  "➢": "Segoe UI Symbol",
  "✓": "Segoe UI Symbol",
};

async function openNumbering(pkg: DocxPackage, create: boolean): Promise<{ doc: XmlDocument; path: string } | null> {
  let path = await pkg.relatedPart(REL_TYPES.numbering);
  if (path && pkg.has(path)) {
    const doc = await pkg.xml(path);
    pkg.setXml(path, doc);
    return { doc, path };
  }
  if (!create) return null;
  path = "word/numbering.xml";
  const doc = parseXml(
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:numbering xmlns:w="${NS.w}" xmlns:r="${NS.r}"></w:numbering>`,
  );
  pkg.setXml(path, doc);
  await pkg.addRelationship(pkg.mainPart, REL_TYPES.numbering, "numbering.xml");
  await pkg.ensureContentTypeOverride(path, CONTENT_TYPES.numbering);
  return { doc, path };
}

/** abstractNum IDs whose levels are bound to heading styles (don't touch them as lists). */
function headingLinkedAbstracts(root: XmlElement, headingStyleIds: Set<string>): Set<string> {
  const out = new Set<string>();
  for (const an of wChildren(root, "abstractNum")) {
    const linked = wChildren(an, "lvl").some((l) => headingStyleIds.has(getW(wChild(l, "pStyle"), "val") ?? ""));
    if (linked) out.add(getW(an, "abstractNumId") ?? "");
  }
  return out;
}

export async function applyListSettings(
  pkg: DocxPackage,
  l: ListSettings,
  headingStyleIds: Set<string>,
): Promise<number> {
  if (!l.enabled) return 0;
  if (l.bulletChar === "preserve" && l.numberFormat === "preserve" && !(l.indentPerLevel > 0)) return 0;
  const n = await openNumbering(pkg, false);
  if (!n) return 0;
  const root = n.doc.documentElement as unknown as XmlElement;
  const skip = headingLinkedAbstracts(root, headingStyleIds);
  let changed = 0;
  for (const an of wChildren(root, "abstractNum")) {
    if (skip.has(getW(an, "abstractNumId") ?? "")) continue;
    for (const lvl of wChildren(an, "lvl")) {
      const ilvl = Number(getW(lvl, "ilvl") ?? 0);
      const fmt = getW(wChild(lvl, "numFmt"), "val") ?? "decimal";
      if (fmt === "bullet" && l.bulletChar !== "preserve") {
        putW(lvl, "lvlText", { val: l.bulletChar }, LVL_ORDER);
        const rPr = ensureW(lvl, "rPr", LVL_ORDER);
        const f = BULLET_FONT[l.bulletChar] ?? "Arial";
        putW(rPr, "rFonts", { ascii: f, hAnsi: f, cs: f, hint: "default" }, RPR_ORDER);
        changed++;
      } else if (fmt !== "bullet" && fmt !== "none" && ilvl === 0 && l.numberFormat !== "preserve") {
        putW(lvl, "numFmt", { val: l.numberFormat }, LVL_ORDER);
        changed++;
      }
      if (l.indentPerLevel > 0) {
        const pPr = ensureW(lvl, "pPr", LVL_ORDER);
        putW(pPr, "ind", { left: cmToTwips(l.indentPerLevel * (ilvl + 1)), hanging: cmToTwips(l.hanging) }, PPR_ORDER);
        changed++;
      }
    }
  }
  return changed;
}

/**
 * Create a 1 / 1.1 / 1.1.1 multilevel list bound to Heading 1-6 styles.
 * Returns the new numId.
 */
export async function createHeadingNumbering(pkg: DocxPackage, headingIds: string[]): Promise<string> {
  const n = (await openNumbering(pkg, true))!;
  const doc = n.doc;
  const root = doc.documentElement as unknown as XmlElement;
  const absIds = wChildren(root, "abstractNum").map((a) => Number(getW(a, "abstractNumId") ?? 0));
  const numIds = wChildren(root, "num").map((a) => Number(getW(a, "numId") ?? 0));
  const absId = String((absIds.length ? Math.max(...absIds) : -1) + 1);
  const numId = String((numIds.length ? Math.max(...numIds) : 0) + 1);

  const an = createW(doc, "abstractNum", { abstractNumId: absId });
  an.appendChild(createW(doc, "nsid", { val: (0x5f000000 + Number(absId)).toString(16).toUpperCase().padStart(8, "0") }));
  an.appendChild(createW(doc, "multiLevelType", { val: "multilevel" }));
  headingIds.forEach((sid, i) => {
    const lvl = createW(doc, "lvl", { ilvl: i });
    lvl.appendChild(createW(doc, "start", { val: 1 }));
    lvl.appendChild(createW(doc, "numFmt", { val: "decimal" }));
    lvl.appendChild(createW(doc, "pStyle", { val: sid }));
    lvl.appendChild(createW(doc, "suff", { val: "tab" }));
    const text = Array.from({ length: i + 1 }, (_, k) => `%${k + 1}`).join(".") + (i === 0 ? "." : "");
    lvl.appendChild(createW(doc, "lvlText", { val: text }));
    lvl.appendChild(createW(doc, "lvlJc", { val: "left" }));
    const pPr = createW(doc, "pPr");
    const hang = 432 + i * 144;
    pPr.appendChild(createW(doc, "ind", { left: hang, hanging: hang }));
    lvl.appendChild(pPr);
    an.appendChild(lvl);
  });
  // abstractNum elements must precede num elements
  const firstNum = wChild(root, "num");
  const anchor = firstNum ?? wChild(root, "numIdMacAtCleanup");
  if (anchor) root.insertBefore(an, anchor);
  else root.appendChild(an);
  const num = createW(doc, "num", { numId });
  num.appendChild(createW(doc, "abstractNumId", { val: absId }));
  const cleanup = wChild(root, "numIdMacAtCleanup");
  if (cleanup) root.insertBefore(num, cleanup);
  else root.appendChild(num);
  return numId;
}
