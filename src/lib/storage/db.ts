"use client";
/**
 * Local persistence (IndexedDB) behind small repository interfaces, so a
 * server-backed implementation (e.g. PostgreSQL via an API route) can replace
 * it without touching UI code.
 */
import { createStore, del, entries, get, set, clear, type UseStore } from "idb-keyval";
import type { FormattingTemplate } from "@/lib/engine/template/types";
import { cloneTemplate, PRESETS } from "@/lib/engine/template/presets";

let templatesDb: UseStore | null = null;
let recentDb: UseStore | null = null;
let filesDb: UseStore | null = null;

const dbs = () => {
  if (!templatesDb) templatesDb = createStore("swf-templates", "templates");
  if (!recentDb) recentDb = createStore("swf-recent", "recent");
  if (!filesDb) filesDb = createStore("swf-files", "files");
  return { templatesDb, recentDb, filesDb };
};

/* ------------------------------ Templates ------------------------------ */

export interface TemplateRepository {
  list(): Promise<FormattingTemplate[]>;
  save(t: FormattingTemplate): Promise<void>;
  remove(id: string): Promise<void>;
}

export const templateRepository: TemplateRepository = {
  async list() {
    const stored = new Map((await entries<string, FormattingTemplate>(dbs().templatesDb)).map(([k, v]) => [k, v]));
    const builtIns = PRESETS.map((p) => (stored.has(p.id) ? { ...stored.get(p.id)!, builtIn: true } : cloneTemplate(p)));
    const custom = [...stored.values()]
      .filter((t) => !PRESETS.some((p) => p.id === t.id))
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    return [...builtIns, ...custom];
  },
  async save(t) {
    await set(t.id, { ...t, updatedAt: new Date().toISOString() }, dbs().templatesDb);
  },
  /** For a built-in preset this resets it to factory values. */
  async remove(id) {
    await del(id, dbs().templatesDb);
  },
};

/* --------------------------- Recent documents --------------------------- */

export interface RecentDocument {
  id: string;
  name: string;
  size: number;
  processedAt: string;
  templateId: string;
  templateName: string;
  paragraphs: number;
  headings: number;
  words: number;
  changes: number;
  hasCopy: boolean;
}

const MAX_RECENT = 30;

export const recentRepository = {
  async list(): Promise<RecentDocument[]> {
    const all = (await entries<string, RecentDocument>(dbs().recentDb)).map(([, v]) => v);
    return all.sort((a, b) => b.processedAt.localeCompare(a.processedAt));
  },
  async add(doc: RecentDocument, bytes?: Uint8Array) {
    await set(doc.id, doc, dbs().recentDb);
    if (bytes && doc.hasCopy) await set(doc.id, bytes, dbs().filesDb);
    const all = await this.list();
    for (const old of all.slice(MAX_RECENT)) await this.remove(old.id);
  },
  async getFile(id: string): Promise<Uint8Array | undefined> {
    return get<Uint8Array>(id, dbs().filesDb);
  },
  async remove(id: string) {
    await del(id, dbs().recentDb);
    await del(id, dbs().filesDb);
  },
  async clearFiles() {
    await clear(dbs().filesDb);
    for (const d of await this.list()) await set(d.id, { ...d, hasCopy: false }, dbs().recentDb);
  },
  async clearAll() {
    await clear(dbs().recentDb);
    await clear(dbs().filesDb);
  },
};

export async function clearAllLocalData() {
  await clear(dbs().templatesDb);
  await recentRepository.clearAll();
}
