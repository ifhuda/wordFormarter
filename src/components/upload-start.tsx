"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { AlertCircle, FlaskConical } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/misc";
import { Dropzone } from "@/components/dropzone";
import { useWorkspace } from "@/lib/store/workspace";
import { useTemplates } from "@/lib/store/templates";
import { useSettings } from "@/lib/store/settings";
import type { FormattingTemplate } from "@/lib/engine";

export function TemplateMini({ t, active, onClick }: { t: FormattingTemplate; active?: boolean; onClick?: () => void }) {
  const h = t.styles;
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "group flex w-full flex-col gap-2 rounded-xl border bg-card p-3 text-left transition-all hover:border-primary/50 hover:shadow-sm cursor-pointer",
        active && "border-primary ring-2 ring-primary/20",
      )}
    >
      <div className="h-[86px] overflow-hidden rounded-md border bg-white px-3 py-2 text-black">
        <div className="truncate leading-tight" style={{ fontFamily: h.title.fontFamily, fontSize: h.title.fontSize * 0.55, fontWeight: h.title.bold ? 700 : 400, textAlign: h.title.alignment === "justify" ? "left" : h.title.alignment }}>
          Document Title
        </div>
        <div className="mt-1 truncate leading-tight" style={{ fontFamily: h.heading1.fontFamily, fontSize: h.heading1.fontSize * 0.55, fontWeight: h.heading1.bold ? 700 : 400 }}>
          1. Heading One
        </div>
        <div className="truncate leading-tight" style={{ fontFamily: h.heading2.fontFamily, fontSize: h.heading2.fontSize * 0.55, fontWeight: h.heading2.bold ? 700 : 400 }}>
          1.1 Heading Two
        </div>
        <div className="mt-0.5 space-y-[3px]">
          {[100, 96, 88].map((w) => (
            <div key={w} className="h-[3px] rounded bg-black/25" style={{ width: `${w}%`, marginLeft: h.normal.firstLine ? 8 : 0 }} />
          ))}
        </div>
      </div>
      <div>
        <div className="flex items-center gap-1.5 text-[13px] font-semibold">
          {t.name}
          {!t.builtIn && <span className="rounded bg-accent px-1 text-[10px] font-medium text-accent-foreground">Custom</span>}
        </div>
        <div className="text-[11.5px] text-muted-foreground">
          {h.normal.fontFamily} {h.normal.fontSize}pt · {h.normal.lineSpacing.mode === "multiple" ? `${h.normal.lineSpacing.value}×` : `${h.normal.lineSpacing.value}pt`} · {t.page.paperSize}
        </div>
      </div>
    </button>
  );
}

export function UploadStart({ showTemplates = true }: { showTemplates?: boolean }) {
  const router = useRouter();
  const loadFile = useWorkspace((s) => s.loadFile);
  const status = useWorkspace((s) => s.status);
  const error = useWorkspace((s) => s.error);
  const templates = useTemplates((s) => s.templates);
  const defaultId = useSettings((s) => s.defaultTemplateId);
  const [selected, setSelected] = useState(defaultId);
  useEffect(() => setSelected(defaultId), [defaultId]);
  const template = templates.find((t) => t.id === selected) ?? templates[0];
  const busy = status === "reading" || status === "analyzing";

  const open = async (input: File | { name: string; bytes: Uint8Array }) => {
    const ok = await loadFile(input, template);
    if (ok) {
      useWorkspace.setState({ templateChosen: true });
      router.push("/format");
    } else toast.error(useWorkspace.getState().error ?? "Could not open the document");
  };

  const sample = async () => {
    const { sampleDocument } = await import("@/lib/sample/builder");
    await open({ name: "Contoh_Laporan_Berantakan.docx", bytes: await sampleDocument() });
  };

  return (
    <div className="flex flex-col gap-5">
      <Dropzone onFiles={(f) => f[0] && open(f[0])} disabled={busy}>
        {busy ? (
          <div className="flex w-full max-w-sm flex-col items-center gap-3 py-4">
            <div className="text-sm font-medium">{status === "reading" ? "Reading file…" : "Analyzing structure, styles and numbering…"}</div>
            <Progress value={status === "reading" ? 35 : 80} />
          </div>
        ) : undefined}
      </Dropzone>
      {status === "error" && error && (
        <div className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
          <AlertCircle className="mt-0.5 size-4 shrink-0" />
          <div>
            <div className="font-medium">This file can’t be processed</div>
            {error}
          </div>
        </div>
      )}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[13px] text-muted-foreground">No document handy? Try a deliberately messy sample report.</p>
        <Button variant="outline" size="sm" onClick={sample} disabled={busy}>
          <FlaskConical /> Try sample document
        </Button>
      </div>
      {showTemplates && (
        <div>
          <div className="mb-2 flex items-baseline justify-between">
            <h3 className="text-[13px] font-semibold">Template</h3>
            <span className="text-[12px] text-muted-foreground">You can change it after upload</span>
          </div>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 xl:grid-cols-5">
            {templates.slice(0, 10).map((t) => (
              <TemplateMini key={t.id} t={t} active={t.id === template?.id} onClick={() => setSelected(t.id)} />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
