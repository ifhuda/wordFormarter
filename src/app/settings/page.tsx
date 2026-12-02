"use client";
import { toast } from "sonner";
import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/misc";
import { SimpleSelect, SwitchRow } from "@/components/form-controls";
import { useSettings } from "@/lib/store/settings";
import { useTemplates } from "@/lib/store/templates";
import { clearAllLocalData, recentRepository } from "@/lib/storage/db";
import { MAX_BATCH_FILES, MAX_FILE_BYTES } from "@/lib/engine/validate";

export default function SettingsPage() {
  const s = useSettings();
  const templates = useTemplates((x) => x.templates);
  const reload = useTemplates((x) => x.load);

  return (
    <div className="scroll-thin h-full overflow-y-auto">
      <div className="mx-auto max-w-3xl px-5 py-8 sm:px-8">
        <h1 className="text-2xl font-semibold tracking-tight">Settings</h1>
        <p className="mt-1 mb-6 text-sm text-muted-foreground">Preferences are stored in this browser only.</p>

        <div className="space-y-5">
          <Card>
            <CardHeader>
              <CardTitle>Defaults</CardTitle>
              <CardDescription>Used when you upload a new document.</CardDescription>
            </CardHeader>
            <CardContent className="grid gap-4 sm:grid-cols-2">
              <label className="grid gap-1.5 text-xs font-medium text-muted-foreground">
                Default template
                <SimpleSelect value={s.defaultTemplateId} onChange={(v) => s.update({ defaultTemplateId: v })} options={templates.map((t) => [t.id, t.name])} />
              </label>
              <label className="grid gap-1.5 text-xs font-medium text-muted-foreground">
                Measurement unit
                <SimpleSelect value={s.unit} onChange={(v) => s.update({ unit: v })} options={[["cm", "Centimeters (cm)"], ["in", "Inches (in)"]]} />
              </label>
              <label className="grid gap-1.5 text-xs font-medium text-muted-foreground">
                Theme
                <SimpleSelect value={s.theme} onChange={(v) => s.update({ theme: v })} options={[["light", "Light"], ["dark", "Dark"], ["system", "System"]]} />
              </label>
              <div className="sm:col-span-2">
                <SwitchRow label="Live preview" hint="Re-apply the template automatically after every change" checked={s.autoPreview} onChange={(v) => s.update({ autoPreview: v })} />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Privacy &amp; storage</CardTitle>
              <CardDescription>
                Documents are processed in memory in your browser. Nothing is uploaded to a server by the web app.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <SwitchRow
                label="Keep local copies of documents"
                hint="Stores the original .docx in this browser (IndexedDB) so you can re-open it from Recent Documents. Off by default."
                checked={s.keepLocalCopies}
                onChange={async (v) => {
                  s.update({ keepLocalCopies: v });
                  if (!v) {
                    await recentRepository.clearFiles();
                    toast("Stored document copies removed");
                  }
                }}
              />
              <div className="rounded-lg bg-muted/50 p-3 text-[12.5px] text-muted-foreground">
                Limits: {Math.round(MAX_FILE_BYTES / 1024 / 1024)} MB per file, {MAX_BATCH_FILES} files per batch. Macro-enabled (.docm), legacy (.doc) and password-protected files are rejected.
              </div>
              <div className="flex flex-wrap gap-2 pt-1">
                <Button variant="outline" size="sm" onClick={async () => { await recentRepository.clearAll(); toast.success("Recent documents cleared"); }}>
                  Clear recent documents
                </Button>
                <Button
                  variant="destructive"
                  size="sm"
                  onClick={async () => {
                    if (!confirm("Delete all custom templates, preset edits, recent documents and settings from this browser?")) return;
                    await clearAllLocalData();
                    s.reset();
                    await reload();
                    toast.success("All local data deleted");
                  }}
                >
                  <Trash2 /> Delete all local data
                </Button>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>About the engine</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-[13px] text-muted-foreground">
              <p>The formatter edits the document’s WordprocessingML directly: it rewrites styles, page setup and direct formatting, and leaves images, footnotes, fields, comments and embedded objects byte-for-byte untouched.</p>
              <p>Known limits: text inside text boxes/shapes is not restyled; SmartArt and charts are preserved but not reformatted; the browser preview approximates Word’s pagination.</p>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
