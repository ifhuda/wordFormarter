/**
 * Thin, dependency-light helpers over @xmldom/xmldom for WordprocessingML.
 *
 * The same code runs in the browser and in Node (API route / tests), which is
 * why we use xmldom instead of the native DOMParser.
 */
import { DOMParser, XMLSerializer } from "@xmldom/xmldom";
import type { Document as XDocument, Element as XElement, Node as XNode } from "@xmldom/xmldom";

export type XmlDocument = XDocument;
export type XmlElement = XElement;
export type XmlNode = XNode;

export const NS = {
  w: "http://schemas.openxmlformats.org/wordprocessingml/2006/main",
  r: "http://schemas.openxmlformats.org/officeDocument/2006/relationships",
  rel: "http://schemas.openxmlformats.org/package/2006/relationships",
  ct: "http://schemas.openxmlformats.org/package/2006/content-types",
  a: "http://schemas.openxmlformats.org/drawingml/2006/main",
  mc: "http://schemas.openxmlformats.org/markup-compatibility/2006",
} as const;

const ELEMENT_NODE = 1;
const TEXT_NODE = 3;

export class XmlParseError extends Error {}

export function parseXml(text: string, partName = "xml"): XmlDocument {
  const errors: string[] = [];
  const parser = new DOMParser({
    onError: (level, msg) => {
      if (level === "fatalError" || level === "error") errors.push(String(msg));
    },
  });
  let doc: XmlDocument;
  try {
    doc = parser.parseFromString(text, "text/xml");
  } catch (e) {
    throw new XmlParseError(`Cannot parse ${partName}: ${(e as Error).message}`);
  }
  if (errors.length || !doc || !doc.documentElement) {
    throw new XmlParseError(`Cannot parse ${partName}: ${errors[0] ?? "empty document"}`);
  }
  return doc;
}

export function serializeXml(doc: XmlDocument): string {
  let out = new XMLSerializer().serializeToString(doc);
  if (!out.startsWith("<?xml")) {
    out = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\r\n' + out;
  }
  return out;
}

export function isElement(n: XmlNode | null | undefined): n is XmlElement {
  return !!n && n.nodeType === ELEMENT_NODE;
}

export function localName(el: XmlElement): string {
  return (el.localName ?? el.nodeName.replace(/^.*:/, "")) as string;
}

/** True if element is in the W namespace with the given local name. */
export function isW(n: XmlNode | null | undefined, name?: string): n is XmlElement {
  if (!isElement(n)) return false;
  if (n.namespaceURI !== NS.w) return false;
  return name ? localName(n) === name : true;
}

export function elementChildren(el: XmlElement): XmlElement[] {
  const out: XmlElement[] = [];
  for (let c = el.firstChild; c; c = c.nextSibling) if (isElement(c)) out.push(c);
  return out;
}

export function wChildren(el: XmlElement, name?: string): XmlElement[] {
  return elementChildren(el).filter((c) => isW(c, name));
}

export function wChild(el: XmlElement | null | undefined, name: string): XmlElement | null {
  if (!el) return null;
  for (let c = el.firstChild; c; c = c.nextSibling) if (isW(c, name)) return c;
  return null;
}

export function wDescendants(el: XmlElement | XmlDocument, name: string): XmlElement[] {
  return Array.from(
    (el as XmlElement).getElementsByTagNameNS(NS.w, name) as unknown as ArrayLike<XmlElement>,
  );
}

export function descendantsNS(el: XmlElement | XmlDocument, ns: string, name: string): XmlElement[] {
  return Array.from((el as XmlElement).getElementsByTagNameNS(ns, name) as unknown as ArrayLike<XmlElement>);
}

export function getW(el: XmlElement | null | undefined, attr: string): string | null {
  if (!el) return null;
  const v = el.getAttributeNS(NS.w, attr);
  if (v !== null && v !== "") return v;
  const v2 = el.getAttribute("w:" + attr);
  return v2 === "" ? null : v2;
}

export function setW(el: XmlElement, attr: string, value: string | number): void {
  // Remove any non-namespaced duplicate first, then set properly.
  el.setAttributeNS(NS.w, "w:" + attr, String(value));
}

export function removeW(el: XmlElement, attr: string): void {
  if (el.hasAttributeNS(NS.w, attr)) el.removeAttributeNS(NS.w, attr);
}

export function createW(doc: XmlDocument, name: string, attrs?: Record<string, string | number>): XmlElement {
  const el = doc.createElementNS(NS.w, "w:" + name);
  if (attrs) for (const [k, v] of Object.entries(attrs)) setW(el, k, v);
  return el;
}

export function ownerDoc(el: XmlElement): XmlDocument {
  return el.ownerDocument as XmlDocument;
}

/**
 * Insert `el` into `parent` respecting the schema sequence `order`
 * (list of local names). Unknown siblings are skipped over conservatively.
 */
export function insertOrdered(parent: XmlElement, el: XmlElement, order: readonly string[]): XmlElement {
  const idx = order.indexOf(localName(el));
  if (idx < 0) {
    parent.appendChild(el);
    return el;
  }
  for (let c = parent.firstChild; c; c = c.nextSibling) {
    if (!isElement(c)) continue;
    const cIdx = order.indexOf(localName(c));
    if (cIdx > idx) {
      parent.insertBefore(el, c);
      return el;
    }
  }
  parent.appendChild(el);
  return el;
}

/** Get-or-create a W child element at the schema-correct position. */
export function ensureW(parent: XmlElement, name: string, order: readonly string[]): XmlElement {
  const existing = wChild(parent, name);
  if (existing) return existing;
  return insertOrdered(parent, createW(ownerDoc(parent), name), order);
}

/** Replace (or create) a W child with fresh attributes. */
export function putW(
  parent: XmlElement,
  name: string,
  attrs: Record<string, string | number>,
  order: readonly string[],
): XmlElement {
  const existing = wChild(parent, name);
  const el = createW(ownerDoc(parent), name, attrs);
  if (existing) {
    parent.replaceChild(el, existing);
    return el;
  }
  return insertOrdered(parent, el, order);
}

export function removeWChildren(parent: XmlElement | null, names: readonly string[]): number {
  if (!parent) return 0;
  let n = 0;
  for (const c of elementChildren(parent)) {
    if (isW(c) && names.includes(localName(c))) {
      parent.removeChild(c);
      n++;
    }
  }
  return n;
}

export function removeEl(el: XmlElement | null | undefined): void {
  if (el && el.parentNode) el.parentNode.removeChild(el);
}

/** Collect visible text of a paragraph/run subtree (w:t, w:tab, w:br, w:sym). */
export function textOf(el: XmlElement): string {
  let out = "";
  const walk = (n: XmlNode) => {
    for (let c = n.firstChild; c; c = c.nextSibling) {
      if (!isElement(c)) continue;
      if (c.namespaceURI === NS.w) {
        const ln = localName(c);
        if (ln === "t") {
          out += textContent(c);
          continue;
        }
        if (ln === "tab") {
          out += "\t";
          continue;
        }
        if (ln === "br" || ln === "cr") {
          out += "\n";
          continue;
        }
        if (ln === "noBreakHyphen") {
          out += "-";
          continue;
        }
        // Skip deleted text and field instructions
        if (ln === "delText" || ln === "instrText" || ln === "pPr" || ln === "rPr") continue;
      }
      walk(c);
    }
  };
  walk(el);
  return out;
}

export function textContent(el: XmlElement): string {
  let s = "";
  for (let c = el.firstChild; c; c = c.nextSibling) {
    if (c.nodeType === TEXT_NODE || c.nodeType === 4) s += (c as unknown as { data: string }).data;
  }
  return s;
}

/** Parse an OOXML on/off value ("true", "1", "on", missing val = true). */
export function onOff(el: XmlElement | null | undefined): boolean | undefined {
  if (!el) return undefined;
  const v = getW(el, "val");
  if (v === null) return true;
  return !(v === "0" || v === "false" || v === "off" || v === "none");
}
