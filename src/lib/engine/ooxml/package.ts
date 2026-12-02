import JSZip from "jszip";
import { NS, parseXml, serializeXml, elementChildren, type XmlDocument } from "./xml";

export const REL_TYPES = {
  officeDocument: "http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument",
  styles: "http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles",
  numbering: "http://schemas.openxmlformats.org/officeDocument/2006/relationships/numbering",
  settings: "http://schemas.openxmlformats.org/officeDocument/2006/relationships/settings",
  header: "http://schemas.openxmlformats.org/officeDocument/2006/relationships/header",
  footer: "http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer",
  theme: "http://schemas.openxmlformats.org/officeDocument/2006/relationships/theme",
  footnotes: "http://schemas.openxmlformats.org/officeDocument/2006/relationships/footnotes",
  endnotes: "http://schemas.openxmlformats.org/officeDocument/2006/relationships/endnotes",
  hyperlink: "http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink",
  image: "http://schemas.openxmlformats.org/officeDocument/2006/relationships/image",
} as const;

export const CONTENT_TYPES = {
  styles: "application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml",
  numbering: "application/vnd.openxmlformats-officedocument.wordprocessingml.numbering+xml",
  settings: "application/vnd.openxmlformats-officedocument.wordprocessingml.settings+xml",
  header: "application/vnd.openxmlformats-officedocument.wordprocessingml.header+xml",
  footer: "application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml",
  macroMain: "application/vnd.ms-word.document.macroEnabled.main+xml",
  templateMain: "application/vnd.openxmlformats-officedocument.wordprocessingml.template.main+xml",
  docMain: "application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml",
} as const;

export interface Relationship {
  id: string;
  type: string;
  target: string;
  targetMode?: string;
}

export class DocxError extends Error {
  constructor(
    message: string,
    public code: "NOT_ZIP" | "NOT_DOCX" | "MACRO" | "CORRUPT" | "TOO_LARGE" | "ENCRYPTED",
  ) {
    super(message);
  }
}

/** Resolve a relationship target relative to the source part. */
export function resolvePartPath(sourcePart: string, target: string): string {
  if (target.startsWith("/")) return target.slice(1);
  const base = sourcePart.includes("/") ? sourcePart.slice(0, sourcePart.lastIndexOf("/")) : "";
  const parts = (base ? base.split("/") : []).concat(target.split("/"));
  const out: string[] = [];
  for (const p of parts) {
    if (p === "..") out.pop();
    else if (p !== "." && p !== "") out.push(p);
  }
  return out.join("/");
}

export function relsPathFor(partPath: string): string {
  const i = partPath.lastIndexOf("/");
  const dir = i >= 0 ? partPath.slice(0, i) : "";
  const file = i >= 0 ? partPath.slice(i + 1) : partPath;
  return (dir ? dir + "/" : "") + "_rels/" + file + ".rels";
}

/**
 * A loaded .docx package. All edits happen on parsed XML kept in a cache;
 * untouched parts (images, embeddings, footnotes, custom XML...) are carried
 * over byte-for-byte by JSZip when saving.
 */
export class DocxPackage {
  private cache = new Map<string, XmlDocument>();
  private dirty = new Set<string>();
  mainPart = "word/document.xml";

  private constructor(public zip: JSZip) {}

  static async load(data: ArrayBuffer | Uint8Array): Promise<DocxPackage> {
    const bytes = data instanceof Uint8Array ? data : new Uint8Array(data);
    if (bytes.length < 4 || bytes[0] !== 0x50 || bytes[1] !== 0x4b) {
      // OLE compound file = encrypted/password-protected docx or legacy .doc
      if (bytes[0] === 0xd0 && bytes[1] === 0xcf) {
        throw new DocxError(
          "This file is password-protected or a legacy .doc file. Save it as an unprotected .docx first.",
          "ENCRYPTED",
        );
      }
      throw new DocxError("The file is not a valid .docx (ZIP signature missing).", "NOT_ZIP");
    }
    let zip: JSZip;
    try {
      zip = await JSZip.loadAsync(bytes);
    } catch {
      throw new DocxError("The file is corrupt or not a valid .docx archive.", "CORRUPT");
    }
    const pkg = new DocxPackage(zip);
    if (!zip.file("[Content_Types].xml")) {
      throw new DocxError("Missing [Content_Types].xml — this is not a Word document.", "NOT_DOCX");
    }
    // Locate main document part via package relationships
    const rootRels = await pkg.relationships("");
    const main = rootRels.find((r) => r.type === REL_TYPES.officeDocument);
    if (main) pkg.mainPart = resolvePartPath("", main.target);
    if (!zip.file(pkg.mainPart)) {
      throw new DocxError("Missing main document part (word/document.xml).", "NOT_DOCX");
    }
    const ct = await pkg.xml("[Content_Types].xml");
    const overrides = elementChildren(ct.documentElement as never);
    for (const o of overrides) {
      const type = o.getAttribute("ContentType") ?? "";
      const part = (o.getAttribute("PartName") ?? "").replace(/^\//, "");
      if (part === pkg.mainPart) {
        if (type === CONTENT_TYPES.macroMain) {
          throw new DocxError("Macro-enabled documents (.docm) are not supported.", "MACRO");
        }
        if (type !== CONTENT_TYPES.docMain && type !== CONTENT_TYPES.templateMain) {
          throw new DocxError(`Unsupported main part type: ${type}`, "NOT_DOCX");
        }
      }
    }
    if (zip.file(/vbaProject\.bin$/i).length > 0) {
      throw new DocxError("The document contains a VBA macro project and was rejected.", "MACRO");
    }
    return pkg;
  }

  has(path: string): boolean {
    return !!this.zip.file(path);
  }

  async text(path: string): Promise<string | null> {
    const f = this.zip.file(path);
    return f ? f.async("string") : null;
  }

  async xml(path: string): Promise<XmlDocument> {
    const cached = this.cache.get(path);
    if (cached) return cached;
    const t = await this.text(path);
    if (t === null) throw new DocxError(`Missing part ${path}`, "CORRUPT");
    const doc = parseXml(t.replace(/^﻿/, ""), path);
    this.cache.set(path, doc);
    return doc;
  }

  async xmlIfExists(path: string): Promise<XmlDocument | null> {
    return this.has(path) || this.cache.has(path) ? this.xml(path) : null;
  }

  /** Register a parsed/new XML part; it will be serialized on save. */
  setXml(path: string, doc: XmlDocument): void {
    this.cache.set(path, doc);
    this.dirty.add(path);
  }

  markDirty(path: string): void {
    this.dirty.add(path);
  }

  async relationships(partPath: string): Promise<Relationship[]> {
    const rp = partPath === "" ? "_rels/.rels" : relsPathFor(partPath);
    if (!this.has(rp) && !this.cache.has(rp)) return [];
    const doc = await this.xml(rp);
    return elementChildren(doc.documentElement as never).map((el) => ({
      id: el.getAttribute("Id") ?? "",
      type: el.getAttribute("Type") ?? "",
      target: el.getAttribute("Target") ?? "",
      targetMode: el.getAttribute("TargetMode") ?? undefined,
    }));
  }

  /** Find a related part path (e.g. styles) of the main document. */
  async relatedPart(type: string, from = this.mainPart): Promise<string | null> {
    const rels = await this.relationships(from);
    const r = rels.find((x) => x.type === type);
    return r ? resolvePartPath(from, r.target) : null;
  }

  async addRelationship(fromPart: string, type: string, target: string): Promise<string> {
    const rp = relsPathFor(fromPart);
    let doc: XmlDocument;
    if (this.has(rp) || this.cache.has(rp)) doc = await this.xml(rp);
    else {
      doc = parseXml(
        `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="${NS.rel}"></Relationships>`,
      );
    }
    const used = new Set(elementChildren(doc.documentElement as never).map((e) => e.getAttribute("Id")));
    let n = used.size + 1;
    let id = `rIdSwf${n}`;
    while (used.has(id)) id = `rIdSwf${++n}`;
    const el = doc.createElementNS(NS.rel, "Relationship");
    el.setAttribute("Id", id);
    el.setAttribute("Type", type);
    el.setAttribute("Target", target);
    doc.documentElement!.appendChild(el);
    this.setXml(rp, doc);
    return id;
  }

  async ensureContentTypeOverride(partPath: string, contentType: string): Promise<void> {
    const doc = await this.xml("[Content_Types].xml");
    const root = doc.documentElement!;
    const name = "/" + partPath;
    for (const o of elementChildren(root as never)) {
      if (o.getAttribute("PartName") === name) {
        o.setAttribute("ContentType", contentType);
        this.markDirty("[Content_Types].xml");
        return;
      }
    }
    const el = doc.createElementNS(NS.ct, "Override");
    el.setAttribute("PartName", name);
    el.setAttribute("ContentType", contentType);
    root.appendChild(el);
    this.markDirty("[Content_Types].xml");
  }

  uniquePartName(dir: string, base: string, ext: string): string {
    let i = 1;
    while (this.has(`${dir}/${base}${i}.${ext}`) || this.cache.has(`${dir}/${base}${i}.${ext}`)) i++;
    return `${dir}/${base}${i}.${ext}`;
  }

  listParts(): string[] {
    return Object.keys(this.zip.files).filter((p) => !this.zip.files[p].dir);
  }

  async save(): Promise<Uint8Array> {
    for (const path of this.dirty) {
      const doc = this.cache.get(path);
      if (doc) this.zip.file(path, serializeXml(doc));
    }
    this.dirty.clear();
    return this.zip.generateAsync({
      type: "uint8array",
      compression: "DEFLATE",
      compressionOptions: { level: 6 },
      mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    });
  }
}
