"use client";
import { create } from "zustand";
import {
  applyFormatting,
  cloneTemplate,
  DocxError,
  IntegrityError,
  parseDocx,
  precheckFile,
  resolveRoles,
  type ApplyReport,
  type BlockRole,
  type DocumentModel,
  type ElementKey,
  type FormattingTemplate,
  type RoleAssignments,
} from "@/lib/engine";

export type Selection =
  | { kind: "element"; key: ElementKey }
  | { kind: "paragraph"; index: number }
  | { kind: "table" }
  | { kind: "page" }
  | { kind: "headerFooter" };

interface Snapshot {
  overrides: RoleAssignments;
  template: FormattingTemplate;
}

export interface LoadedFile {
  name: string;
  size: number;
  bytes: Uint8Array;
  loadedAt: string;
}

export interface FormatOutput {
  bytes: Uint8Array;
  report: ApplyReport;
  key: string;
}

interface WorkspaceState {
  file: LoadedFile | null;
  model: DocumentModel | null;
  status: "idle" | "reading" | "analyzing" | "ready" | "error";
  error: string | null;
  template: FormattingTemplate | null;
  baseTemplateId: string | null;
  templateDirty: boolean;
  overrides: RoleAssignments;
  past: Snapshot[];
  future: Snapshot[];
  lastEditAt: number;
  lastEditTag: string;
  selection: Selection;
  output: FormatOutput | null;
  formatting: boolean;
  formatError: string | null;
  templateChosen: boolean;
  structureReviewed: boolean;

  loadFile: (input: File | { name: string; bytes: Uint8Array }, template: FormattingTemplate) => Promise<boolean>;
  clear: () => void;
  chooseTemplate: (t: FormattingTemplate) => void;
  updateTemplate: (fn: (t: FormattingTemplate) => void, tag?: string) => void;
  setRole: (index: number, role: BlockRole) => void;
  setRoles: (changes: Record<number, BlockRole>) => void;
  clearRole: (index: number) => void;
  resetRoles: () => void;
  undo: () => void;
  redo: () => void;
  select: (s: Selection) => void;
  markReviewed: () => void;
  markTemplateSaved: (t: FormattingTemplate) => void;
  runFormat: () => Promise<FormatOutput | null>;
  roles: () => RoleAssignments;
}

const HISTORY_LIMIT = 100;

export const useWorkspace = create<WorkspaceState>()((set, get) => {
  const snapshot = (): Snapshot | null => {
    const s = get();
    return s.template ? { overrides: { ...s.overrides }, template: cloneTemplate(s.template) } : null;
  };
  const pushHistory = (tag: string) => {
    const s = get();
    const now = Date.now();
    // Coalesce rapid edits of the same control (typing in a number field)
    if (tag && tag === s.lastEditTag && now - s.lastEditAt < 800) {
      set({ lastEditAt: now });
      return;
    }
    const snap = snapshot();
    if (!snap) return;
    set({ past: [...s.past, snap].slice(-HISTORY_LIMIT), future: [], lastEditAt: now, lastEditTag: tag });
  };

  return {
    file: null,
    model: null,
    status: "idle",
    error: null,
    template: null,
    baseTemplateId: null,
    templateDirty: false,
    overrides: {},
    past: [],
    future: [],
    lastEditAt: 0,
    lastEditTag: "",
    selection: { kind: "element", key: "heading1" },
    output: null,
    formatting: false,
    formatError: null,
    templateChosen: false,
    structureReviewed: false,

    async loadFile(input, template) {
      const name = input.name;
      set({ status: "reading", error: null, output: null, formatError: null });
      try {
        let bytes: Uint8Array;
        if (input instanceof File) {
          const head = new Uint8Array(await input.slice(0, 4).arrayBuffer());
          const check = precheckFile(input.name, input.size, input.type, head);
          if (!check.ok) throw new Error(check.error);
          bytes = new Uint8Array(await input.arrayBuffer());
        } else {
          bytes = input.bytes;
          const check = precheckFile(name, bytes.length, "", bytes.slice(0, 4));
          if (!check.ok) throw new Error(check.error);
        }
        set({ status: "analyzing" });
        // Let the UI paint the "analyzing" state before the CPU-bound parse
        await new Promise((r) => setTimeout(r, 30));
        const model = await parseDocx(bytes, name);
        set({
          file: { name, size: bytes.length, bytes, loadedAt: new Date().toISOString() },
          model,
          status: "ready",
          template: cloneTemplate(template),
          baseTemplateId: template.id,
          templateDirty: false,
          overrides: {},
          past: [],
          future: [],
          selection: { kind: "element", key: "heading1" },
          templateChosen: false,
          structureReviewed: false,
        });
        return true;
      } catch (e) {
        const msg =
          e instanceof DocxError || e instanceof Error ? e.message : "The document could not be read.";
        set({ status: "error", error: msg });
        return false;
      }
    },

    clear() {
      set({
        file: null,
        model: null,
        status: "idle",
        error: null,
        output: null,
        overrides: {},
        past: [],
        future: [],
        formatError: null,
        templateChosen: false,
        structureReviewed: false,
      });
    },

    chooseTemplate(t) {
      pushHistory("choose-template");
      set({ template: cloneTemplate(t), baseTemplateId: t.id, templateDirty: false, templateChosen: true, lastEditTag: "" });
    },

    updateTemplate(fn, tag = "") {
      const cur = get().template;
      if (!cur) return;
      pushHistory(tag || Math.random().toString());
      const next = cloneTemplate(cur);
      fn(next);
      set({ template: next, templateDirty: true });
    },

    setRole(index, role) {
      pushHistory("");
      set({ overrides: { ...get().overrides, [index]: role }, lastEditTag: "" });
    },

    setRoles(changes) {
      pushHistory("");
      set({ overrides: { ...get().overrides, ...changes }, lastEditTag: "" });
    },

    clearRole(index) {
      pushHistory("");
      const { [index]: _removed, ...rest } = get().overrides;
      void _removed;
      set({ overrides: rest, lastEditTag: "" });
    },

    resetRoles() {
      pushHistory("");
      set({ overrides: {}, lastEditTag: "" });
    },

    undo() {
      const s = get();
      const prev = s.past[s.past.length - 1];
      const cur = snapshot();
      if (!prev || !cur) return;
      set({
        past: s.past.slice(0, -1),
        future: [cur, ...s.future].slice(0, HISTORY_LIMIT),
        overrides: prev.overrides,
        template: prev.template,
        templateDirty: true,
        lastEditTag: "",
      });
    },

    redo() {
      const s = get();
      const next = s.future[0];
      const cur = snapshot();
      if (!next || !cur) return;
      set({
        future: s.future.slice(1),
        past: [...s.past, cur],
        overrides: next.overrides,
        template: next.template,
        templateDirty: true,
        lastEditTag: "",
      });
    },

    select(selection) {
      set({ selection });
    },

    markReviewed() {
      set({ structureReviewed: true });
    },

    markTemplateSaved(t) {
      set({ baseTemplateId: t.id, templateDirty: false, template: cloneTemplate(t) });
    },

    roles() {
      const { model, overrides } = get();
      return model ? resolveRoles(model, overrides) : {};
    },

    async runFormat() {
      const { file, model, template, overrides, output } = get();
      if (!file || !model || !template) return null;
      const key = JSON.stringify([file.loadedAt, overrides, template]);
      if (output && output.key === key) return output;
      set({ formatting: true, formatError: null });
      try {
        const { bytes, report } = await applyFormatting(file.bytes, resolveRoles(model, overrides), template);
        const out = { bytes, report, key };
        // Discard stale results if inputs changed meanwhile
        const now = get();
        if (JSON.stringify([now.file?.loadedAt, now.overrides, now.template]) === key) set({ output: out });
        set({ formatting: false });
        return out;
      } catch (e) {
        const msg =
          e instanceof IntegrityError
            ? "Safety check failed — the result would have changed document content, so it was discarded. " + e.message
            : (e as Error).message || "Formatting failed.";
        set({ formatting: false, formatError: msg });
        return null;
      }
    },
  };
});
