"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import JSZip from "jszip";
import { AlertCircle, CheckCircle2, Download, FileArchive, Pencil, Play, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, Progress, Spinner } from "@/components/ui/misc";
import { Dropzone } from "@/components/dropzone";
import { TemplatePicker } from "@/components/workspace/settings-panel";
import { applyFormatting, formatBytes, inspectDocument, MAX_BATCH_FILES, parseDocx, precheckFile, resolveRoles, type FormattingTemplate } from "@/lib/engine";
import { useTemplates } from "@/lib/store/templates";
import { useSettings } from "@/lib/store/settings";
import { useWorkspace } from "@/lib/store/workspace";
import { downloadBlob, formattedName } from "@/lib/utils";
import { DOCX_MIME } from "@/lib/engine/validate";

interface Item {
  id: string;
  file: File;
  status: "queued" | "processing" | "done" | "error";
  error?: string;
  out?: Uint8Array;
  headings?: number;
  issues?: number;
  ms?: number;
}

export default function BatchPage() {
  const router = useRouter();
  const templates = useTemplates((s) => s.templates);
  const defaultId = useSettings((s) => s.defaultTemplateId);
  const [templateId, setTemplateId] = useState<string>(defaultId);
  const [items, setItems] = useState<Item[]>([]);
  const [running, setRunning] = useState(false);
  const template = templates.find((t) => t.id === templateId) ?? templates[0];

  const add = (files: File[]) => {
    const room = MAX_BATCH_FILES - items.length;
    if (files.length > room) toast.warning(`Batch limit is ${MAX_BATCH_FILES} files — ${files.length - room} skipped.`);
    const next: Item[] = files.slice(0, Math.max(0, room)).map((f) => {
      const c = precheckFile(f.name, f.size, f.type);
      return { id: `${f.name}-${f.size}-${Math.random()}`, file: f, status: c.ok ? "queued" : "error", error: c.error };
    });
    setItems((cur) => [...cur, ...next]);
  };

  const patch = (id: string, p: Partial<Item>) => setItems((cur) => cur.map((x) => (x.id === id ? { ...x, ...p } : x)));

  const run = async (t: FormattingTemplate) => {
    setRunning(true);
    for (const it of items) {
      if (it.status !== "queued") continue;
      patch(it.id, { status: "processing", error: undefined });
      await new Promise((r) => setTimeout(r, 10));
      try {
        const t0 = performance.now();
        const bytes = new Uint8Array(await it.file.arrayBuffer());
        const model = await parseDocx(bytes, it.file.name);
        const roles = resolveRoles(model, {});
        const { bytes: out, report } = await applyFormatting(bytes, roles, t);
        patch(it.id, {
          status: "done",
          out,
          headings: Object.values(report.headingsByLevel).reduce((a, b) => a + b, 0),
          issues: inspectDocument(model, roles).filter((i) => i.type === "hierarchy-skip" || i.type === "first-heading-level").length,
          ms: Math.round(performance.now() - t0),
        });
      } catch (e) {
        patch(it.id, { status: "error", error: (e as Error).message });
      }
    }
    setRunning(false);
  };

  const done = items.filter((i) => i.status === "done");
  const progress = items.length ? (items.filter((i) => i.status === "done" || i.status === "error").length / items.length) * 100 : 0;

  const zipAll = async () => {
    const zip = new JSZip();
    const used = new Set<string>();
    for (const d of done) {
      let n = formattedName(d.file.name);
      let k = 2;
      while (used.has(n)) n = formattedName(d.file.name, `formatted_${k++}`);
      used.add(n);
      zip.file(n, d.out!);
    }
    const blob = await zip.generateAsync({ type: "blob", compression: "DEFLATE" });
    downloadBlob(blob, `formatted_${new Date().toISOString().slice(0, 10)}.zip`, "application/zip");
    useSettings.getState().update({ documentsProcessed: useSettings.getState().documentsProcessed + done.length });
  };

  return (
    <div className="scroll-thin h-full overflow-y-auto">
      <div className="mx-auto max-w-5xl px-5 py-8 sm:px-8">
        <h1 className="text-2xl font-semibold tracking-tight">Batch processing</h1>
        <p className="mt-1 mb-6 text-sm text-muted-foreground">
          Apply one template to up to {MAX_BATCH_FILES} documents with automatic heading detection, then download them as a ZIP. Open any file in the workspace to review it manually.
        </p>
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_280px]">
          <Dropzone multiple compact onFiles={add} disabled={running} />
          <Card className="flex flex-col gap-3 p-4">
            <div className="text-[13px] font-semibold">Template</div>
            <TemplatePicker value={template?.id ?? null} dirty={false} onChange={(t) => setTemplateId(t.id)} />
            <Button disabled={running || !items.some((i) => i.status === "queued") || !template} onClick={() => run(template)}>
              {running ? <Spinner /> : <Play />} Format {items.filter((i) => i.status === "queued").length} file(s)
            </Button>
            <Button variant="outline" disabled={done.length === 0 || running} onClick={zipAll}>
              <FileArchive /> Download ZIP ({done.length})
            </Button>
          </Card>
        </div>

        {items.length > 0 && (
          <Card className="mt-5 overflow-hidden">
            <div className="flex items-center gap-3 border-b px-4 py-2.5">
              <span className="text-[13px] font-medium">{items.length} file(s)</span>
              <Progress value={progress} className="max-w-xs" />
              <Button size="xs" variant="ghost" className="ml-auto" disabled={running} onClick={() => setItems([])}>
                <Trash2 /> Clear
              </Button>
            </div>
            <ul className="divide-y">
              {items.map((it) => (
                <li key={it.id} className="flex items-center gap-3 px-4 py-2.5 text-sm">
                  {it.status === "done" ? (
                    <CheckCircle2 className="size-4 shrink-0 text-success" />
                  ) : it.status === "error" ? (
                    <AlertCircle className="size-4 shrink-0 text-destructive" />
                  ) : it.status === "processing" ? (
                    <Spinner className="size-4 shrink-0 text-primary" />
                  ) : (
                    <span className="size-4 shrink-0 rounded-full border-2" />
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-medium">{it.file.name}</div>
                    <div className="text-[12px] text-muted-foreground">
                      {formatBytes(it.file.size)}
                      {it.status === "done" && ` · ${it.headings} headings · ${it.ms} ms`}
                      {it.status === "done" && it.issues ? <span className="text-warning"> · {it.issues} hierarchy issue(s) — review recommended</span> : null}
                      {it.error && <span className="text-destructive"> · {it.error}</span>}
                    </div>
                  </div>
                  <Button
                    size="xs"
                    variant="ghost"
                    disabled={running || (it.status === "error" && !precheckFile(it.file.name, it.file.size, it.file.type).ok)}
                    onClick={async () => {
                      const bytes = new Uint8Array(await it.file.arrayBuffer());
                      if (await useWorkspace.getState().loadFile({ name: it.file.name, bytes }, template)) router.push("/format");
                    }}
                  >
                    <Pencil /> Review
                  </Button>
                  <Button size="xs" variant="outline" disabled={!it.out} onClick={() => downloadBlob(it.out!, formattedName(it.file.name), DOCX_MIME)}>
                    <Download />
                  </Button>
                </li>
              ))}
            </ul>
          </Card>
        )}
      </div>
    </div>
  );
}
