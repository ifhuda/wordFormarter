import { getW, isElement, isW, localName, NS, textContent, wChild, type XmlElement } from "./xml";

export interface BodyItem {
  kind: "p" | "tbl";
  el: XmlElement;
  inSdt: boolean;
  tocSdt: boolean;
  sectionIndex: number;
}

/**
 * Walk the document body in reading order. Paragraphs/tables inside content
 * controls (w:sdt) and custom XML are included. Paragraph and table indices
 * from this walk are the stable identifiers shared by parser and formatter.
 */
export function walkBody(body: XmlElement): BodyItem[] {
  const out: BodyItem[] = [];
  let section = 0;
  const visit = (container: XmlElement, inSdt: boolean, toc: boolean) => {
    for (let c = container.firstChild; c; c = c.nextSibling) {
      if (!isElement(c) || c.namespaceURI !== NS.w) continue;
      const ln = localName(c);
      if (ln === "p") {
        out.push({ kind: "p", el: c, inSdt, tocSdt: toc, sectionIndex: section });
        const pPr = wChild(c, "pPr");
        if (pPr && wChild(pPr, "sectPr")) section++;
      } else if (ln === "tbl") {
        out.push({ kind: "tbl", el: c, inSdt, tocSdt: toc, sectionIndex: section });
      } else if (ln === "sdt") {
        const sdtPr = wChild(c, "sdtPr");
        const gallery = getW(wChild(wChild(sdtPr, "docPartObj"), "docPartGallery"), "val") ?? "";
        const isToc = /table of contents/i.test(gallery);
        const content = wChild(c, "sdtContent");
        if (content) visit(content, true, toc || isToc);
      } else if (ln === "customXml" || ln === "ins" || ln === "moveTo") {
        visit(c, inSdt, toc);
      }
    }
  };
  visit(body, false, false);
  return out;
}

const RUN_CONTAINERS = new Set([
  "hyperlink",
  "ins",
  "smartTag",
  "fldSimple",
  "sdt",
  "sdtContent",
  "customXml",
  "moveTo",
  "dir",
  "bdo",
  "del",
  "moveFrom",
]);

/** Runs that belong to this paragraph (not to text boxes nested inside drawings). */
export function paragraphRuns(p: XmlElement, includeDeleted = true): XmlElement[] {
  const out: XmlElement[] = [];
  const visit = (el: XmlElement) => {
    for (let c = el.firstChild; c; c = c.nextSibling) {
      if (!isElement(c) || c.namespaceURI !== NS.w) continue;
      const ln = localName(c);
      if (ln === "r") out.push(c);
      else if (RUN_CONTAINERS.has(ln)) {
        if (!includeDeleted && (ln === "del" || ln === "moveFrom")) continue;
        visit(c);
      }
    }
  };
  visit(p);
  return out;
}

export function runText(r: XmlElement): string {
  let s = "";
  for (let c = r.firstChild; c; c = c.nextSibling) {
    if (!isElement(c) || c.namespaceURI !== NS.w) continue;
    switch (localName(c)) {
      case "t":
        s += textContent(c);
        break;
      case "tab":
      case "ptab":
        s += "\t";
        break;
      case "br":
      case "cr":
        s += getW(c, "type") === "page" ? "" : "\n";
        break;
      case "noBreakHyphen":
        s += "-";
        break;
      case "sym":
        s += "□";
        break;
    }
  }
  return s;
}

export function paragraphText(p: XmlElement): string {
  return paragraphRuns(p, false)
    .map(runText)
    .join("");
}

export function runHasDrawing(r: XmlElement): boolean {
  for (let c = r.firstChild; c; c = c.nextSibling) {
    if (isW(c, "drawing") || isW(c, "pict") || isW(c, "object")) return true;
    if (isElement(c) && c.namespaceURI === NS.mc) return true; // AlternateContent (shapes/charts)
  }
  return false;
}

export function runHasPageBreak(r: XmlElement): boolean {
  for (let c = r.firstChild; c; c = c.nextSibling) {
    if (isW(c, "br") && getW(c, "type") === "page") return true;
    if (isW(c, "lastRenderedPageBreak")) continue;
  }
  return false;
}
