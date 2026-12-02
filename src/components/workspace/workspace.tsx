"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  Check,
  ChevronDown,
  Columns2,
  Download,
  Eye,
  FileText,
  Minus,
  Plus,
  Redo2,
  RefreshCw,
  RotateCcw,
  Undo2,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/misc";
import { Tooltip } from "@/components/ui/tooltip";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { autoFixPlan, formatBytes, inspectDocument, resolveRoles } from "@/lib/engine";
import { useWorkspace } from "@/lib/store/workspace";
import { useSettings } from "@/lib/store/settings";
import { useTemplates } from "@/lib/store/templates";
import { StructurePanel } from "./structure-panel";
import { SettingsPanel } from "./settings-panel";
import { DocxPreview, type DocxPreviewHandle } from "./docx-preview";
import { AutoFixDialog, DownloadDialog, SaveTemplateDialog } from "./dialogs";

type Panel = "structure" | "preview" | "settings";

const STEPS = ["Upload", "Analyze", "Template", "Review", "Configure", "Preview", "Apply", "Download"] as const;

function Stepper({ done, current, onStep }: { done: boolean[]; current: number; onStep: (i: number) => void }) {
  return (
    <ol className="hidden items-center gap-1 xl:flex">
      {STEPS.map((s, i) => (
        <li key={s} className="flex items-center gap-1">
          <button
            onClick={() => onStep(i)}
            className={cn(
              "flex items-center gap-1.5 rounded-full py-0.5 pr-2 pl-0.5 text-[12px] font-medium transition-colors cursor-pointer",
              i === current ? "bg-accent text-accent-foreground" : done[i] ? "text-foreground hover:bg-muted" : "text-muted-foreground hover:bg-muted",
            )}
          >
            <span
              className={cn(
                "grid size-5 place-items-center rounded-full text-[10px] font-semibold",
                done[i] ? "bg-primary text-primary-foreground" : i === current ? "border-2 border-primary text-primary" : "border border-input",
              )}
            >
              {done[i] ? <Check className="size-3" /> : i + 1}
            </span>
            {s}
          </button>
          {i < STEPS.length - 1 && <span className={cn("h-px w-3", done[i] ? "bg-primary/50" : "bg-border")} />}
        </li>
      ))}
    </ol>
  );
}

export function Workspace() {
  const router = useRouter();
  const s = useWorkspace();
  const { file, model, template, overrides, output, formatting, formatError } = s;
  const autoPreview = useSettings((x) => x.autoPreview);
  const templates = useTemplates((x) => x.templates);
  const defaultTemplateId = useSettings((x) => x.defaultTemplateId);
  const [panel, setPanel] = useState<Panel>("preview");
  const [mode, setMode] = useState<"formatted" | "original" | "compare">("formatted");
  const [zoom, setZoom] = useState(0.9);
  const [saveOpen, setSaveOpen] = useState(false);
  const [fixOpen, setFixOpen] = useState(false);
  const [dlOpen, setDlOpen] = useState(false);
  const [downloaded, setDownloaded] = useState(false);
  const previewRef = useRef<DocxPreviewHandle>(null);
  const originalRef = useRef<DocxPreviewHandle>(null);

  const roles = useMemo(() => (model ? resolveRoles(model, overrides) : {}), [model, overrides]);
  const issues = useMemo(() => (model ? inspectDocument(model, roles) : []), [model, roles]);
  const plan = useMemo(() => autoFixPlan(issues), [issues]);

  // Live preview: re-run the engine shortly after any change
  useEffect(() => {
    if (!file || !template || !autoPreview) return;
    const t = setTimeout(() => void useWorkspace.getState().runFormat(), 350);
    return () => clearTimeout(t);
  }, [file, template, overrides, autoPreview]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.isContentEditable)) return;
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === "z" && !e.shiftKey) (e.preventDefault(), useWorkspace.getState().undo());
      if (mod && (e.key.toLowerCase() === "y" || (e.key.toLowerCase() === "z" && e.shiftKey))) (e.preventDefault(), useWorkspace.getState().redo());
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const locate = useCallback(
    (text: string) => {
      if (!text.trim()) return;
      if (mode === "original") originalRef.current?.scrollToText(text);
      else previewRef.current?.scrollToText(text);
    },
    [mode],
  );

  const resetAll = () => {
    const base = templates.find((t) => t.id === s.baseTemplateId && !s.templateDirty) ?? templates.find((t) => t.id === defaultTemplateId) ?? templates[0];
    useWorkspace.setState({ overrides: {}, past: [], future: [], output: null, structureReviewed: false });
    if (base) useWorkspace.getState().chooseTemplate(base);
    useWorkspace.setState({ past: [], templateChosen: false, templateDirty: false });
    setDlOpen(false);
    toast("Reset to the original document and detected structure.");
  };

  if (!file || !model || !template) return null;

  const outputFresh = !!output && output.key === JSON.stringify([file.loadedAt, overrides, template]);
  const done = [
    true,
    true,
    s.templateChosen || s.templateDirty,
    s.structureReviewed || Object.keys(overrides).length > 0,
    s.templateDirty,
    outputFresh,
    downloaded,
    downloaded,
  ];
  const current = done.findIndex((d) => !d);
  const onStep = (i: number) => {
    if (i === 2) {
      setPanel("settings");
      useWorkspace.setState({ templateChosen: true });
    }
    if (i === 3) setPanel("structure");
    if (i === 4) setPanel("settings");
    if (i === 5) setPanel("preview");
    if (i >= 6) setDlOpen(true);
  };

  const pages = model.stats.pagesFromMetadata;

  const preview = (
    <div className="flex h-full min-h-0 flex-col bg-canvas">
      <div className="flex flex-wrap items-center gap-2 border-b bg-card/70 px-3 py-2 backdrop-blur">
        <ToggleGroup type="single" value={mode} onValueChange={(v) => v && setMode(v as typeof mode)}>
          <ToggleGroupItem value="formatted" className="px-2 text-[12px]"><Eye className="size-3.5" /> Formatted</ToggleGroupItem>
          <ToggleGroupItem value="original" className="px-2 text-[12px]"><FileText className="size-3.5" /> Original</ToggleGroupItem>
          <ToggleGroupItem value="compare" className="px-2 text-[12px]"><Columns2 className="size-3.5" /> Compare</ToggleGroupItem>
        </ToggleGroup>
        <div className="flex items-center rounded-md border bg-card">
          <Button size="icon-xs" variant="ghost" aria-label="Zoom out" onClick={() => setZoom((z) => Math.max(0.4, +(z - 0.1).toFixed(2)))}><Minus /></Button>
          <span className="w-11 text-center text-[12px] tabular-nums">{Math.round(zoom * 100)}%</span>
          <Button size="icon-xs" variant="ghost" aria-label="Zoom in" onClick={() => setZoom((z) => Math.min(1.6, +(z + 0.1).toFixed(2)))}><Plus /></Button>
        </div>
        <div className="ml-auto flex items-center gap-2 text-[12px] text-muted-foreground">
          {formatting ? (
            <span className="flex items-center gap-1.5"><Spinner className="size-3" /> Applying…</span>
          ) : formatError ? (
            <span className="text-destructive">Error</span>
          ) : outputFresh ? (
            <span className="flex items-center gap-1.5"><span className="size-1.5 rounded-full bg-success" /> Live preview</span>
          ) : (
            <Button size="xs" variant="outline" onClick={() => void s.runFormat()}><RefreshCw /> Refresh preview</Button>
          )}
        </div>
      </div>
      {formatError && <div className="m-3 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">{formatError}</div>}
      <div className={cn("min-h-0 flex-1", mode === "compare" ? "grid grid-cols-2 divide-x" : "")}>
        {(mode === "original" || mode === "compare") && (
          <div className="scroll-thin h-full overflow-auto">
            <DocxPreview ref={originalRef} bytes={file.bytes} zoom={mode === "compare" ? zoom * 0.52 : zoom} label={mode === "compare" ? "Original" : undefined} />
          </div>
        )}
        {(mode === "formatted" || mode === "compare") && (
          <div className="scroll-thin h-full overflow-auto">
            {output ? (
              <DocxPreview ref={previewRef} bytes={output.bytes} zoom={mode === "compare" ? zoom * 0.52 : zoom} label={mode === "compare" ? "Formatted" : undefined} />
            ) : (
              <div className="flex h-full items-center justify-center gap-2 text-sm text-muted-foreground"><Spinner /> Preparing preview…</div>
            )}
          </div>
        )}
      </div>
      <div className="border-t bg-card/60 px-3 py-1 text-[11px] text-muted-foreground">
        Web preview approximates Microsoft Word — line and page breaks can differ slightly. The downloaded .docx is what Word renders.
      </div>
    </div>
  );

  return (
    <div className="flex h-full min-h-0 flex-col">
      {/* Toolbar */}
      <header className="flex flex-wrap items-center gap-3 border-b bg-card px-4 py-2.5">
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="grid size-8 shrink-0 place-items-center rounded-md bg-[#2b579a] text-[11px] font-bold text-white">W</div>
          <div className="min-w-0">
            <div className="truncate text-[13.5px] font-semibold" title={file.name}>{file.name}</div>
            <div className="text-[11.5px] text-muted-foreground">
              {formatBytes(file.size)} · {pages ? `${pages} page${pages === 1 ? "" : "s"}` : `~${model.stats.pagesEstimated} page${model.stats.pagesEstimated === 1 ? "" : "s"}`} · {model.stats.words.toLocaleString()} words · analyzed in {model.parseMs} ms
            </div>
          </div>
          <Tooltip content="Close document">
            <Button size="icon-xs" variant="ghost" aria-label="Close document" onClick={() => { s.clear(); router.push("/format"); }}><X /></Button>
          </Tooltip>
        </div>
        <div className="mx-auto">
          <Stepper done={done} current={current} onStep={onStep} />
        </div>
        <div className="ml-auto flex items-center gap-1.5">
          <Tooltip content="Undo (Ctrl+Z)">
            <Button size="icon-sm" variant="ghost" aria-label="Undo" disabled={s.past.length === 0} onClick={s.undo}><Undo2 /></Button>
          </Tooltip>
          <Tooltip content="Redo (Ctrl+Y)">
            <Button size="icon-sm" variant="ghost" aria-label="Redo" disabled={s.future.length === 0} onClick={s.redo}><Redo2 /></Button>
          </Tooltip>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button size="sm" variant="outline"><RotateCcw /> Reset <ChevronDown className="size-3 opacity-60" /></Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onClick={() => s.resetRoles()}>Revert structure to automatic detection</DropdownMenuItem>
              <DropdownMenuItem
                onClick={() => {
                  const base = templates.find((t) => t.id === s.baseTemplateId);
                  if (base) s.chooseTemplate(base);
                }}
              >
                Discard formatting changes
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem variant="destructive" onClick={resetAll}>Reset everything to original</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          <Button size="sm" onClick={() => setDlOpen(true)}>
            <Download /> Apply &amp; Download
          </Button>
        </div>
      </header>

      {model.warnings.length > 0 && (
        <div className="border-b bg-warning/10 px-4 py-1.5 text-[12px]">{model.warnings.join(" · ")}</div>
      )}

      {/* Mobile panel switcher */}
      <div className="flex border-b bg-card p-1.5 lg:hidden">
        {(["structure", "preview", "settings"] as Panel[]).map((p) => (
          <button key={p} onClick={() => setPanel(p)} className={cn("flex-1 rounded-md py-1.5 text-[13px] font-medium capitalize cursor-pointer", panel === p ? "bg-accent text-accent-foreground" : "text-muted-foreground")}>
            {p}
          </button>
        ))}
      </div>

      {/* 3 panels */}
      <div className="grid min-h-0 flex-1 lg:grid-cols-[300px_minmax(0,1fr)_340px] 2xl:grid-cols-[330px_minmax(0,1fr)_370px]">
        <aside className={cn("min-h-0 border-r bg-card", panel === "structure" ? "block" : "hidden lg:block")}>
          <StructurePanel issues={issues} onAutoFix={() => setFixOpen(true)} onLocate={locate} />
        </aside>
        <section className={cn("min-h-0", panel === "preview" ? "block" : "hidden lg:block")}>{preview}</section>
        <aside className={cn("min-h-0 border-l bg-card", panel === "settings" ? "block" : "hidden lg:block")}>
          <SettingsPanel onSaveTemplate={() => setSaveOpen(true)} />
        </aside>
      </div>

      <SaveTemplateDialog open={saveOpen} onOpenChange={setSaveOpen} />
      <AutoFixDialog open={fixOpen} onOpenChange={setFixOpen} plan={plan} />
      <DownloadDialog open={dlOpen} onOpenChange={setDlOpen} onReset={resetAll} onDownloaded={() => setDownloaded(true)} />
    </div>
  );
}
