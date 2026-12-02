"use client";
import { useEffect, useMemo, useState } from "react";
import { Copy, Save, Undo2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/misc";
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectSeparator, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { StyleEditor } from "@/components/settings/style-editor";
import { DocumentSettings } from "@/components/settings/document-settings";
import {
  ASSIGNABLE_ROLES,
  ROLE_LABELS,
  similarParagraphs,
  type BlockRole,
  type ElementKey,
  type FormattingTemplate,
} from "@/lib/engine";
import { useWorkspace } from "@/lib/store/workspace";
import { useTemplates } from "@/lib/store/templates";
import { useSettings } from "@/lib/store/settings";
import { ConfidenceDot, RoleChip } from "./role-chip";

const ROLE_TO_ELEMENT: Partial<Record<BlockRole, ElementKey>> = {
  title: "title",
  subtitle: "subtitle",
  heading1: "heading1",
  heading2: "heading2",
  heading3: "heading3",
  heading4: "heading4",
  heading5: "heading5",
  heading6: "heading6",
  normal: "normal",
  list: "list",
  caption: "caption",
};

export function TemplatePicker({ value, dirty, onChange }: { value: string | null; dirty: boolean; onChange: (t: FormattingTemplate) => void }) {
  const templates = useTemplates((s) => s.templates);
  const builtIn = templates.filter((t) => t.builtIn);
  const custom = templates.filter((t) => !t.builtIn);
  return (
    <Select value={value ?? undefined} onValueChange={(id) => { const t = templates.find((x) => x.id === id); if (t) onChange(t); }}>
      <SelectTrigger size="sm" aria-label="Template" className="font-medium">
        <SelectValue placeholder="Choose template" />
        {dirty && <span className="ml-auto mr-1 rounded bg-warning/25 px-1 text-[10px] font-semibold">Modified</span>}
      </SelectTrigger>
      <SelectContent>
        <SelectGroup>
          <SelectLabel>Presets</SelectLabel>
          {builtIn.map((t) => (
            <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>
          ))}
        </SelectGroup>
        {custom.length > 0 && (
          <>
            <SelectSeparator />
            <SelectGroup>
              <SelectLabel>My templates</SelectLabel>
              {custom.map((t) => (
                <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>
              ))}
            </SelectGroup>
          </>
        )}
      </SelectContent>
    </Select>
  );
}

function ParagraphInspector({ index }: { index: number }) {
  const model = useWorkspace((s) => s.model)!;
  const overrides = useWorkspace((s) => s.overrides);
  const setRole = useWorkspace((s) => s.setRole);
  const setRoles = useWorkspace((s) => s.setRoles);
  const clearRole = useWorkspace((s) => s.clearRole);
  const p = model.paragraphs[index];
  const role = overrides[index] ?? p.detected.role;
  const similar = useMemo(() => similarParagraphs(model.paragraphs, index), [model, index]);
  const f = p.features;
  if (!p) return null;
  return (
    <div className="rounded-xl border bg-muted/30 p-3">
      <div className="mb-2 flex items-center gap-2">
        <RoleChip role={role} />
        <span className="text-[12px] font-semibold">Paragraph {index + 1}</span>
        {overrides[index] !== undefined && <Badge variant="accent">Edited</Badge>}
      </div>
      <p className="line-clamp-3 rounded-md border bg-card px-2.5 py-2 text-[12.5px] leading-snug">{p.text.trim() || <i className="text-muted-foreground">(empty paragraph)</i>}</p>

      <div className="mt-3 grid grid-cols-[1fr_auto] items-end gap-2">
        <div className="flex flex-col gap-1.5">
          <span className="text-xs font-medium text-muted-foreground">Classify as</span>
          <Select value={ASSIGNABLE_ROLES.includes(role) ? role : undefined} onValueChange={(v) => setRole(index, v as BlockRole)}>
            <SelectTrigger size="sm" aria-label="Paragraph role">
              <SelectValue placeholder={ROLE_LABELS[role]} />
            </SelectTrigger>
            <SelectContent>
              {ASSIGNABLE_ROLES.map((r) => (
                <SelectItem key={r} value={r}>{ROLE_LABELS[r]}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        {overrides[index] !== undefined ? (
          <Button size="sm" variant="ghost" onClick={() => clearRole(index)}>
            <Undo2 /> Detected
          </Button>
        ) : (
          <Button size="sm" variant="ghost" onClick={() => setRole(index, "normal")} disabled={role === "normal"}>
            Ignore
          </Button>
        )}
      </div>
      {similar.length > 1 && (
        <Button
          size="xs"
          variant="outline"
          className="mt-2 w-full"
          onClick={() => setRoles(Object.fromEntries(similar.map((i) => [i, role])))}
        >
          <Copy /> Apply “{ROLE_LABELS[role]}” to {similar.length} similar paragraphs
        </Button>
      )}

      <div className="mt-3 space-y-1 text-[11.5px] text-muted-foreground">
        <div className="flex items-center gap-1.5 font-medium text-foreground">
          <ConfidenceDot value={p.detected.confidence} /> Detected {ROLE_LABELS[p.detected.role]} · {Math.round(p.detected.confidence * 100)}% · {p.detected.source}
        </div>
        <ul className="list-disc space-y-0.5 pl-4">
          {p.detected.reasons.map((r, i) => (
            <li key={i}>{r}</li>
          ))}
        </ul>
        <div className="pt-1">
          Current: {f.fontFamily} {f.fontSize}pt{f.boldRatio > 0.8 ? ", bold" : ""} · {f.alignment} · style “{p.styleName ?? "Normal"}”
        </div>
      </div>
    </div>
  );
}

export function SettingsPanel({ onSaveTemplate }: { onSaveTemplate: () => void }) {
  const template = useWorkspace((s) => s.template)!;
  const model = useWorkspace((s) => s.model)!;
  const overrides = useWorkspace((s) => s.overrides);
  const selection = useWorkspace((s) => s.selection);
  const select = useWorkspace((s) => s.select);
  const update = useWorkspace((s) => s.updateTemplate);
  const chooseTemplate = useWorkspace((s) => s.chooseTemplate);
  const baseId = useWorkspace((s) => s.baseTemplateId);
  const dirty = useWorkspace((s) => s.templateDirty);
  const unit = useSettings((s) => s.unit);
  const [tab, setTab] = useState("element");
  const [open, setOpen] = useState<string[]>(["page"]);

  useEffect(() => {
    if (selection.kind === "table") {
      setTab("document");
      setOpen((o) => (o.includes("tables") ? o : [...o, "tables"]));
    } else if (selection.kind === "page") {
      setTab("document");
      setOpen((o) => (o.includes("page") ? o : [...o, "page"]));
    } else if (selection.kind === "headerFooter") {
      setTab("document");
      setOpen((o) => (o.includes("headerFooter") ? o : [...o, "headerFooter"]));
    } else setTab("element");
  }, [selection]);

  const docFonts = useMemo(() => [...new Set(model.paragraphs.flatMap((p) => p.features.fontFamilies))], [model]);

  let element: ElementKey = "heading1";
  if (selection.kind === "element") element = selection.key;
  if (selection.kind === "paragraph") {
    const p = model.paragraphs[selection.index];
    element = ROLE_TO_ELEMENT[overrides[selection.index] ?? p.detected.role] ?? "normal";
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="space-y-2 border-b px-4 pt-3 pb-3">
        <div className="flex items-center justify-between">
          <h2 className="text-[13px] font-semibold">Formatting Settings</h2>
          <Button size="xs" variant={dirty ? "default" : "ghost"} onClick={onSaveTemplate}>
            <Save /> Save template
          </Button>
        </div>
        <TemplatePicker value={baseId} dirty={dirty} onChange={chooseTemplate} />
      </div>
      <Tabs value={tab} onValueChange={setTab} className="min-h-0 flex-1 gap-0">
        <div className="px-4 pt-3">
          <TabsList className="w-full">
            <TabsTrigger value="element">Element</TabsTrigger>
            <TabsTrigger value="document">Document</TabsTrigger>
          </TabsList>
        </div>
        <TabsContent value="element" className="scroll-thin min-h-0 overflow-y-auto px-4 pt-3 pb-8">
          <div className="flex flex-col gap-4">
            {selection.kind === "paragraph" && <ParagraphInspector index={selection.index} />}
            <StyleEditor
              template={template}
              element={element}
              update={update}
              unit={unit}
              docFonts={docFonts}
              onElementChange={(k) => select({ kind: "element", key: k })}
            />
          </div>
        </TabsContent>
        <TabsContent value="document" className="scroll-thin min-h-0 overflow-y-auto px-4 pb-8">
          <DocumentSettings
            template={template}
            update={update}
            unit={unit}
            open={open}
            onOpenChange={setOpen}
            docFonts={docFonts}
            mixedOrientation={new Set(model.sections.map((s) => s.orientation)).size > 1}
          />
        </TabsContent>
      </Tabs>
    </div>
  );
}
