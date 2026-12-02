"use client";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { CheckCircle2, Download, FileDown, RefreshCcw, RotateCcw, ShieldAlert, ShieldCheck, TriangleAlert, Wand2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input, Textarea } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Spinner } from "@/components/ui/misc";
import { ROLE_LABELS, type BlockRole } from "@/lib/engine";
import { useWorkspace, type FormatOutput } from "@/lib/store/workspace";
import { useTemplates } from "@/lib/store/templates";
import { useSettings } from "@/lib/store/settings";
import { recentRepository } from "@/lib/storage/db";
import { downloadBlob, formattedName, sanitizeFileName, uid } from "@/lib/utils";
import { DOCX_MIME } from "@/lib/engine/validate";

/* ------------------------------ Save template ------------------------------ */

export function SaveTemplateDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  const template = useWorkspace((s) => s.template);
  const markSaved = useWorkspace((s) => s.markTemplateSaved);
  const { save, createFrom } = useTemplates();
  const [name, setName] = useState("");
  const [desc, setDesc] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (open && template) {
      setName(template.builtIn ? `${template.name} — custom` : template.name);
      setDesc(template.description);
    }
  }, [open, template]);
  if (!template) return null;

  const saveAsNew = async () => {
    setBusy(true);
    const t = await createFrom({ ...template }, name, desc);
    markSaved(t);
    setBusy(false);
    onOpenChange(false);
    toast.success(`Template “${t.name}” saved`);
  };
  const overwrite = async () => {
    setBusy(true);
    const t = { ...template, name: template.builtIn ? template.name : name, description: desc };
    await save(t);
    markSaved(t);
    setBusy(false);
    onOpenChange(false);
    toast.success(`Template “${t.name}” updated`);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Save template</DialogTitle>
          <DialogDescription>Reuse these settings on your next documents. Templates are stored in this browser and can be exported as JSON.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-3">
          <div className="grid gap-1.5">
            <Label htmlFor="tpl-name">Name</Label>
            <Input id="tpl-name" value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="tpl-desc">Description</Label>
            <Textarea id="tpl-desc" value={desc} onChange={(e) => setDesc(e.target.value)} rows={2} />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={overwrite} disabled={busy}>
            {template.builtIn ? `Update preset “${template.name}”` : "Update existing"}
          </Button>
          <Button onClick={saveAsNew} disabled={busy || !name.trim()}>
            Save as new template
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/* ------------------------------ Auto-fix ------------------------------ */

export function AutoFixDialog({
  open,
  onOpenChange,
  plan,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  plan: Array<{ paragraphIndex: number; role: BlockRole; reason: string }>;
}) {
  const model = useWorkspace((s) => s.model);
  const setRoles = useWorkspace((s) => s.setRoles);
  const [checked, setChecked] = useState<Set<number>>(new Set());
  useEffect(() => setChecked(new Set(plan.map((p) => p.paragraphIndex))), [plan, open]);
  if (!model) return null;
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent wide>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><Wand2 className="size-5 text-primary" /> Smart auto-fix</DialogTitle>
          <DialogDescription>
            These changes fix heading-hierarchy problems. Only paragraph classification changes — text is never touched. Formatting inconsistencies (fonts, sizes) are fixed automatically when the template is applied.
          </DialogDescription>
        </DialogHeader>
        <div className="max-h-[50vh] space-y-1.5 overflow-y-auto scroll-thin">
          {plan.map((c) => {
            const p = model.paragraphs[c.paragraphIndex];
            const on = checked.has(c.paragraphIndex);
            return (
              <label key={c.paragraphIndex} className="flex cursor-pointer gap-3 rounded-lg border p-2.5 text-sm hover:bg-accent/40">
                <input
                  type="checkbox"
                  className="mt-1 accent-[var(--primary)]"
                  checked={on}
                  onChange={() => {
                    const n = new Set(checked);
                    if (on) n.delete(c.paragraphIndex);
                    else n.add(c.paragraphIndex);
                    setChecked(n);
                  }}
                />
                <div className="min-w-0 flex-1">
                  <div className="truncate font-medium">{p.text.trim()}</div>
                  <div className="text-xs text-muted-foreground">
                    {ROLE_LABELS[useWorkspace.getState().overrides[c.paragraphIndex] ?? p.detected.role]} → <b className="text-foreground">{ROLE_LABELS[c.role]}</b> · {c.reason}
                  </div>
                </div>
              </label>
            );
          })}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button
            disabled={checked.size === 0}
            onClick={() => {
              setRoles(Object.fromEntries(plan.filter((c) => checked.has(c.paragraphIndex)).map((c) => [c.paragraphIndex, c.role])));
              toast.success(`Applied ${checked.size} fix${checked.size > 1 ? "es" : ""}. Undo with Ctrl+Z.`);
              onOpenChange(false);
            }}
          >
            Apply {checked.size} change{checked.size === 1 ? "" : "s"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/* ------------------------------ Apply & download ------------------------------ */

function Stat({ label, value }: { label: string; value: number | string }) {
  return (
    <div className="rounded-lg border bg-muted/30 px-3 py-2">
      <div className="text-lg font-semibold tabular-nums">{value}</div>
      <div className="text-[11.5px] text-muted-foreground">{label}</div>
    </div>
  );
}

export function DownloadDialog({ open, onOpenChange, onReset, onDownloaded }: { open: boolean; onOpenChange: (v: boolean) => void; onReset: () => void; onDownloaded?: () => void }) {
  const file = useWorkspace((s) => s.file);
  const model = useWorkspace((s) => s.model);
  const template = useWorkspace((s) => s.template);
  const runFormat = useWorkspace((s) => s.runFormat);
  const formatError = useWorkspace((s) => s.formatError);
  const keepCopies = useSettings((s) => s.keepLocalCopies);
  const bump = useSettings((s) => s.update);
  const [out, setOut] = useState<FormatOutput | null>(null);
  const [busy, setBusy] = useState(false);
  const [name, setName] = useState("");

  const run = async () => {
    setBusy(true);
    setOut(await runFormat());
    setBusy(false);
  };

  useEffect(() => {
    if (open && file) {
      setName(formattedName(file.name));
      run();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  if (!file || !model || !template) return null;
  const r = out?.report;
  const headings = r ? Object.entries(r.headingsByLevel).sort() : [];

  const download = async (filename: string) => {
    if (!out) return;
    downloadBlob(out.bytes, sanitizeFileName(filename), DOCX_MIME);
    onDownloaded?.();
    try {
      await recentRepository.add(
        {
          id: uid("doc"),
          name: file.name,
          size: file.size,
          processedAt: new Date().toISOString(),
          templateId: template.id,
          templateName: template.name,
          paragraphs: model.stats.paragraphs,
          headings: Object.values(out.report.headingsByLevel).reduce((a, b) => a + b, 0),
          words: model.stats.words,
          changes: out.report.directPropsRemoved + out.report.paragraphsRestyled,
          hasCopy: keepCopies,
        },
        keepCopies ? file.bytes : undefined,
      );
    } catch {
      /* storage unavailable — non-fatal */
    }
    bump({ documentsProcessed: useSettings.getState().documentsProcessed + 1 });
    toast.success(`Downloaded ${sanitizeFileName(filename)}`);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent wide>
        <DialogHeader>
          <DialogTitle>Apply formatting &amp; download</DialogTitle>
          <DialogDescription>
            Template <b className="text-foreground">{template.name}</b> applied to a copy of <b className="text-foreground">{file.name}</b>. Your original file is unchanged.
          </DialogDescription>
        </DialogHeader>

        {busy && (
          <div className="flex items-center gap-3 rounded-lg border p-6 text-sm text-muted-foreground">
            <Spinner /> Applying template and running safety checks…
          </div>
        )}
        {!busy && formatError && (
          <div className="flex gap-3 rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">
            <ShieldAlert className="size-5 shrink-0" /> {formatError}
          </div>
        )}

        {!busy && r && (
          <div className="grid gap-4">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              <Stat label="Paragraphs restyled" value={r.paragraphsRestyled} />
              <Stat label="Headings applied" value={headings.reduce((a, [, n]) => a + n, 0)} />
              <Stat label="Direct overrides removed" value={r.directPropsRemoved} />
              <Stat label="Tables formatted" value={r.tablesFormatted} />
            </div>
            <div className="flex flex-wrap gap-1.5 text-xs">
              {headings.map(([k, n]) => (
                <span key={k} className="rounded-md bg-accent px-2 py-0.5 text-accent-foreground">{k}: {n}</span>
              ))}
              <span className="rounded-md bg-muted px-2 py-0.5">{r.sectionsUpdated} section{r.sectionsUpdated === 1 ? "" : "s"} page setup</span>
              {r.headerFooterParts.length > 0 && <span className="rounded-md bg-muted px-2 py-0.5">{r.headerFooterParts.length} header/footer parts generated</span>}
              {r.listLevelsAdjusted > 0 && <span className="rounded-md bg-muted px-2 py-0.5">{r.listLevelsAdjusted} list levels adjusted</span>}
              {r.preservedAlignments > 0 && <span className="rounded-md bg-muted px-2 py-0.5">{r.preservedAlignments} centered/right lines kept</span>}
            </div>

            <div className="rounded-lg border">
              <div className="flex items-center gap-2 border-b px-3 py-2 text-sm font-medium">
                {r.integrity.ok ? <ShieldCheck className="size-4 text-success" /> : <ShieldAlert className="size-4 text-destructive" />}
                Integrity checks — content, order and objects compared before/after
              </div>
              <div className="grid grid-cols-1 gap-x-4 px-3 py-2 text-[12.5px] sm:grid-cols-2">
                {r.integrity.checks.map((c) => (
                  <div key={c.name} className="flex items-center gap-2 py-0.5">
                    <CheckCircle2 className={c.ok ? "size-3.5 text-success" : "size-3.5 text-destructive"} />
                    <span className="flex-1">{c.name}</span>
                    <span className="tabular-nums text-muted-foreground">{c.before === c.after ? c.after : `${c.before} → ${c.after}`}</span>
                  </div>
                ))}
              </div>
            </div>

            {r.warnings.length > 0 && (
              <div className="space-y-1.5 rounded-lg border border-warning/40 bg-warning/10 p-3 text-[12.5px]">
                {r.warnings.map((w, i) => (
                  <div key={i} className="flex gap-2"><TriangleAlert className="mt-0.5 size-3.5 shrink-0" /> {w}</div>
                ))}
              </div>
            )}
            {model.warnings.length > 0 && (
              <div className="text-[12px] text-muted-foreground">Document notes: {model.warnings.join(" ")}</div>
            )}

            <div className="grid gap-1.5">
              <Label htmlFor="out-name">File name</Label>
              <div className="flex gap-2">
                <Input id="out-name" value={name} onChange={(e) => setName(e.target.value)} />
                <Button variant="outline" onClick={() => download(name)} disabled={!name.trim()}>
                  <FileDown /> Download as…
                </Button>
              </div>
            </div>
          </div>
        )}

        <DialogFooter className="sm:justify-between">
          <div className="flex gap-2">
            <Button variant="ghost" size="sm" onClick={onReset}>
              <RotateCcw /> Reset to original
            </Button>
            <Button variant="ghost" size="sm" onClick={run} disabled={busy}>
              <RefreshCcw /> Re-apply template
            </Button>
          </div>
          <Button onClick={() => download(formattedName(file.name))} disabled={!out || busy}>
            <Download /> Download formatted document
          </Button>
        </DialogFooter>
        <p className="-mt-2 text-[11.5px] text-muted-foreground">Took {r?.durationMs ?? "–"} ms · verified by re-opening the generated package.</p>
      </DialogContent>
    </Dialog>
  );
}
