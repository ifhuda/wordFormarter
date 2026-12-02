"use client";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { toast } from "sonner";
import { ArrowLeft, Download, Redo2, Save, Undo2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/misc";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { StyleEditor } from "@/components/settings/style-editor";
import { DocumentSettings } from "@/components/settings/document-settings";
import { DocxPreview } from "@/components/workspace/docx-preview";
import { RoleChip } from "@/components/workspace/role-chip";
import { cn } from "@/lib/utils";
import { applyFormatting, cloneTemplate, ELEMENT_LABELS, parseDocx, resolveRoles, type DocumentModel, type ElementKey, type FormattingTemplate } from "@/lib/engine";
import { useTemplates } from "@/lib/store/templates";
import { useSettings } from "@/lib/store/settings";
import { exportTemplate } from "@/lib/template-io";

const ELEMENTS = Object.keys(ELEMENT_LABELS) as ElementKey[];

export default function TemplateEditorPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { templates, loaded, save } = useTemplates();
  const unit = useSettings((s) => s.unit);
  const [t, setT] = useState<FormattingTemplate | null>(null);
  const [past, setPast] = useState<FormattingTemplate[]>([]);
  const [future, setFuture] = useState<FormattingTemplate[]>([]);
  const [element, setElement] = useState<ElementKey>("heading1");
  const [open, setOpen] = useState<string[]>(["page"]);
  const [sample, setSample] = useState<{ bytes: Uint8Array; model: DocumentModel } | null>(null);
  const [out, setOut] = useState<Uint8Array | null>(null);
  const [busy, setBusy] = useState(false);
  const [dirty, setDirty] = useState(false);
  const lastTag = useRef({ tag: "", at: 0 });

  useEffect(() => {
    if (!loaded || t) return;
    const found = templates.find((x) => x.id === id);
    if (found) setT(cloneTemplate(found));
  }, [loaded, templates, id, t]);

  useEffect(() => {
    (async () => {
      const { sampleDocument } = await import("@/lib/sample/builder");
      const bytes = await sampleDocument();
      setSample({ bytes, model: await parseDocx(bytes, "sample.docx") });
    })();
  }, []);

  useEffect(() => {
    if (!t || !sample) return;
    const h = setTimeout(async () => {
      setBusy(true);
      try {
        const r = await applyFormatting(sample.bytes, resolveRoles(sample.model, {}), t);
        setOut(r.bytes);
      } catch (e) {
        toast.error((e as Error).message);
      }
      setBusy(false);
    }, 300);
    return () => clearTimeout(h);
  }, [t, sample]);

  const tRef = useRef<FormattingTemplate | null>(null);
  useEffect(() => {
    tRef.current = t;
  }, [t]);
  const update = useMemo(
    () => (fn: (x: FormattingTemplate) => void, tag = "") => {
      const cur = tRef.current;
      if (!cur) return;
      const now = Date.now();
      if (!(tag && tag === lastTag.current.tag && now - lastTag.current.at < 800)) setPast((p) => [...p.slice(-80), cur]);
      lastTag.current = { tag, at: now };
      setFuture([]);
      const next = cloneTemplate(cur);
      fn(next);
      tRef.current = next;
      setT(next);
      setDirty(true);
    },
    [],
  );

  if (!loaded) return <div className="flex h-full items-center justify-center"><Spinner /></div>;
  if (!t)
    return (
      <div className="p-10 text-center text-sm text-muted-foreground">
        Template not found. <Link href="/templates" className="text-primary">Back to templates</Link>
      </div>
    );

  const undo = () => {
    const prev = past[past.length - 1];
    if (!prev) return;
    setFuture((f) => [t, ...f]);
    setPast((p) => p.slice(0, -1));
    setT(prev);
  };
  const redo = () => {
    const next = future[0];
    if (!next) return;
    setPast((p) => [...p, t]);
    setFuture((f) => f.slice(1));
    setT(next);
  };

  return (
    <div className="flex h-full min-h-0 flex-col">
      <header className="flex flex-wrap items-center gap-3 border-b bg-card px-4 py-2.5">
        <Button asChild size="icon-sm" variant="ghost" aria-label="Back"><Link href="/templates"><ArrowLeft /></Link></Button>
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
          <Input aria-label="Template name" className="h-8 max-w-xs font-semibold" value={t.name} onChange={(e) => update((x) => void (x.name = e.target.value), "name")} />
          <Input aria-label="Description" className="h-8 max-w-md text-muted-foreground" value={t.description} onChange={(e) => update((x) => void (x.description = e.target.value), "desc")} />
          {t.builtIn && <span className="text-[12px] text-muted-foreground">Preset — edits are saved as your version and can be restored to factory settings.</span>}
        </div>
        <Button size="icon-sm" variant="ghost" aria-label="Undo" disabled={!past.length} onClick={undo}><Undo2 /></Button>
        <Button size="icon-sm" variant="ghost" aria-label="Redo" disabled={!future.length} onClick={redo}><Redo2 /></Button>
        <Button size="sm" variant="outline" onClick={() => exportTemplate(t)}><Download /> Export</Button>
        <Button
          size="sm"
          disabled={!dirty || !t.name.trim()}
          onClick={async () => {
            await save(t);
            setDirty(false);
            toast.success("Template saved");
            router.refresh();
          }}
        >
          <Save /> Save
        </Button>
      </header>
      <div className="grid min-h-0 flex-1 lg:grid-cols-[220px_minmax(0,1fr)_360px]">
        <aside className="hidden min-h-0 overflow-y-auto border-r bg-card p-3 lg:block">
          <div className="mb-2 px-1 text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">Elements</div>
          {ELEMENTS.map((k) => (
            <button
              key={k}
              onClick={() => setElement(k)}
              className={cn("flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-[13px] hover:bg-accent cursor-pointer", element === k && "bg-accent ring-1 ring-primary/30")}
            >
              <RoleChip role={k as never} />
              <span className="flex-1 truncate">{ELEMENT_LABELS[k]}</span>
              <span className="text-[11px] text-muted-foreground tabular-nums">{t.styles[k].fontSize}</span>
            </button>
          ))}
        </aside>
        <section className="relative min-h-0 overflow-auto bg-canvas scroll-thin">
          <div className="sticky top-0 z-10 flex items-center justify-between border-b bg-card/80 px-3 py-1.5 text-[12px] text-muted-foreground backdrop-blur">
            <span>Live preview on a sample document</span>
            {busy && <span className="flex items-center gap-1.5"><Spinner className="size-3" /> Updating</span>}
          </div>
          {out ? <DocxPreview bytes={out} zoom={0.8} /> : <div className="flex h-64 items-center justify-center"><Spinner /></div>}
        </section>
        <aside className="min-h-0 border-l bg-card">
          <Tabs defaultValue="element" className="h-full min-h-0 gap-0">
            <div className="px-4 pt-3">
              <TabsList className="w-full">
                <TabsTrigger value="element">Element</TabsTrigger>
                <TabsTrigger value="document">Document</TabsTrigger>
              </TabsList>
            </div>
            <TabsContent value="element" className="scroll-thin min-h-0 overflow-y-auto px-4 pt-3 pb-8">
              <StyleEditor template={t} element={element} update={update} unit={unit} onElementChange={setElement} />
            </TabsContent>
            <TabsContent value="document" className="scroll-thin min-h-0 overflow-y-auto px-4 pb-8">
              <DocumentSettings template={t} update={update} unit={unit} open={open} onOpenChange={setOpen} />
            </TabsContent>
          </Tabs>
        </aside>
      </div>
    </div>
  );
}
