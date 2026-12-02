"use client";
import Link from "next/link";
import { useRef } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Copy, Download, MoreHorizontal, Pencil, Plus, RotateCcw, Star, Trash2, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/misc";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { TemplateMini } from "@/components/upload-start";
import { useTemplates } from "@/lib/store/templates";
import { useSettings } from "@/lib/store/settings";
import { getPreset, validateTemplate, type FormattingTemplate } from "@/lib/engine";
import { exportTemplate } from "@/lib/template-io";

export default function TemplatesPage() {
  const router = useRouter();
  const { templates, duplicate, remove, createFrom } = useTemplates();
  const defaultId = useSettings((s) => s.defaultTemplateId);
  const update = useSettings((s) => s.update);
  const fileInput = useRef<HTMLInputElement>(null);

  const isModified = (t: FormattingTemplate) => t.builtIn && t.updatedAt !== getPreset(t.id)?.updatedAt;

  const importFiles = async (files: FileList | null) => {
    for (const f of Array.from(files ?? [])) {
      if (f.size > 512 * 1024) {
        toast.error(`${f.name}: file too large for a template`);
        continue;
      }
      try {
        const { template, errors } = validateTemplate(JSON.parse(await f.text()));
        if (!template) {
          toast.error(`${f.name}: ${errors.slice(0, 3).join("; ")}`);
          continue;
        }
        const t = await createFrom(template, template.name, template.description);
        toast.success(`Imported “${t.name}”`);
      } catch {
        toast.error(`${f.name} is not valid JSON`);
      }
    }
  };

  const builtIn = templates.filter((t) => t.builtIn);
  const custom = templates.filter((t) => !t.builtIn);

  const card = (t: FormattingTemplate) => (
    <div key={t.id} className="relative">
      <TemplateMini t={t} onClick={() => router.push(`/templates/${t.id}`)} />
      <div className="absolute top-2 right-2 flex items-center gap-1">
        {t.id === defaultId && <Badge variant="default" className="shadow-sm"><Star className="fill-current" /> Default</Badge>}
        {isModified(t) && <Badge variant="warning">Modified</Badge>}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button size="icon-xs" variant="outline" aria-label={`Actions for ${t.name}`} className="bg-card/95"><MoreHorizontal /></Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onClick={() => router.push(`/templates/${t.id}`)}><Pencil /> Edit</DropdownMenuItem>
            <DropdownMenuItem onClick={async () => { const d = await duplicate(t.id); if (d) toast.success(`Created “${d.name}”`); }}><Copy /> Duplicate</DropdownMenuItem>
            <DropdownMenuItem disabled={t.id === defaultId} onClick={() => { update({ defaultTemplateId: t.id }); toast.success(`“${t.name}” is now the default`); }}><Star /> Set as default</DropdownMenuItem>
            <DropdownMenuItem onClick={() => exportTemplate(t)}><Download /> Export JSON</DropdownMenuItem>
            <DropdownMenuSeparator />
            {t.builtIn ? (
              <DropdownMenuItem disabled={!isModified(t)} onClick={async () => { await remove(t.id); toast.success(`“${t.name}” restored to factory settings`); }}>
                <RotateCcw /> Restore factory settings
              </DropdownMenuItem>
            ) : (
              <DropdownMenuItem
                variant="destructive"
                onClick={async () => {
                  if (!confirm(`Delete template “${t.name}”? This cannot be undone.`)) return;
                  await remove(t.id);
                  if (t.id === defaultId) update({ defaultTemplateId: "professional-standard" });
                  toast.success("Template deleted");
                }}
              >
                <Trash2 /> Delete
              </DropdownMenuItem>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </div>
  );

  return (
    <div className="scroll-thin h-full overflow-y-auto">
      <div className="mx-auto max-w-6xl px-5 py-8 sm:px-8">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">My Templates</h1>
            <p className="mt-1 text-sm text-muted-foreground">Reusable formatting rules: page setup, fonts, heading styles, headers/footers, lists and tables.</p>
          </div>
          <div className="flex gap-2">
            <input ref={fileInput} type="file" accept="application/json,.json" multiple hidden onChange={(e) => { importFiles(e.target.files); e.target.value = ""; }} />
            <Button variant="outline" size="sm" onClick={() => fileInput.current?.click()}><Upload /> Import JSON</Button>
            <Button
              size="sm"
              onClick={async () => {
                const base = templates.find((x) => x.id === defaultId) ?? templates[0];
                const t = await createFrom(base, "New template", "My custom formatting");
                router.push(`/templates/${t.id}`);
              }}
            >
              <Plus /> New template
            </Button>
          </div>
        </div>

        <h2 className="mb-3 text-[13px] font-semibold text-muted-foreground uppercase tracking-wide">Presets</h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">{builtIn.map(card)}</div>

        <h2 className="mt-9 mb-3 text-[13px] font-semibold text-muted-foreground uppercase tracking-wide">Custom templates</h2>
        {custom.length === 0 ? (
          <div className="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">
            No custom templates yet. Create one, duplicate a preset, or save your settings from the <Link className="text-primary underline-offset-2 hover:underline" href="/format">Format Document</Link> workspace.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">{custom.map(card)}</div>
        )}
      </div>
    </div>
  );
}
