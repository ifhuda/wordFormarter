"use client";
import { create } from "zustand";
import type { FormattingTemplate } from "@/lib/engine/template/types";
import { cloneTemplate, PRESETS } from "@/lib/engine/template/presets";
import { templateRepository } from "@/lib/storage/db";
import { uid } from "@/lib/utils";

interface TemplateState {
  templates: FormattingTemplate[];
  loaded: boolean;
  load: () => Promise<void>;
  save: (t: FormattingTemplate) => Promise<void>;
  createFrom: (base: FormattingTemplate, name: string, description?: string) => Promise<FormattingTemplate>;
  duplicate: (id: string) => Promise<FormattingTemplate | null>;
  remove: (id: string) => Promise<void>;
  get: (id: string) => FormattingTemplate | undefined;
}

export const useTemplates = create<TemplateState>()((set, getState) => ({
  templates: PRESETS.map(cloneTemplate),
  loaded: false,
  async load() {
    try {
      const templates = await templateRepository.list();
      set({ templates, loaded: true });
    } catch {
      set({ loaded: true }); // IndexedDB unavailable (private mode) — keep presets
    }
  },
  async save(t) {
    await templateRepository.save(t);
    await getState().load();
  },
  async createFrom(base, name, description) {
    const now = new Date().toISOString();
    const t: FormattingTemplate = {
      ...cloneTemplate(base),
      id: uid("tpl"),
      name: name.trim() || "Untitled template",
      description: description ?? base.description,
      builtIn: false,
      createdAt: now,
      updatedAt: now,
    };
    await getState().save(t);
    return t;
  },
  async duplicate(id) {
    const src = getState().get(id);
    if (!src) return null;
    return getState().createFrom(src, `${src.name} (copy)`);
  },
  async remove(id) {
    await templateRepository.remove(id);
    await getState().load();
  },
  get(id) {
    return getState().templates.find((t) => t.id === id);
  },
}));
