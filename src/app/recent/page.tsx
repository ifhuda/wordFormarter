"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { FolderOpen, HardDrive, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge, Card } from "@/components/ui/misc";
import { recentRepository, type RecentDocument } from "@/lib/storage/db";
import { formatBytes } from "@/lib/engine/validate";
import { useWorkspace } from "@/lib/store/workspace";
import { useTemplates } from "@/lib/store/templates";
import { useSettings } from "@/lib/store/settings";
import { timeAgo } from "@/lib/utils";

export default function RecentPage() {
  const router = useRouter();
  const [docs, setDocs] = useState<RecentDocument[] | null>(null);
  const loadFile = useWorkspace((s) => s.loadFile);
  const templates = useTemplates((s) => s.templates);
  const keep = useSettings((s) => s.keepLocalCopies);

  const refresh = () => recentRepository.list().then(setDocs).catch(() => setDocs([]));
  useEffect(() => {
    refresh();
  }, []);

  const reopen = async (d: RecentDocument) => {
    const bytes = await recentRepository.getFile(d.id);
    if (!bytes) return toast.error("No local copy stored for this document.");
    const t = templates.find((x) => x.id === d.templateId) ?? templates[0];
    if (await loadFile({ name: d.name, bytes }, t)) router.push("/format");
  };

  return (
    <div className="scroll-thin h-full overflow-y-auto">
      <div className="mx-auto max-w-5xl px-5 py-8 sm:px-8">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">Recent Documents</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              {keep ? "Local copies are kept in this browser so you can re-open documents." : "Only metadata is kept. Enable local copies in Settings to re-open documents later."}
            </p>
          </div>
          {docs && docs.length > 0 && (
            <Button
              variant="outline"
              size="sm"
              onClick={async () => {
                if (!confirm("Remove all recent documents and stored copies from this browser?")) return;
                await recentRepository.clearAll();
                refresh();
              }}
            >
              <Trash2 /> Clear history
            </Button>
          )}
        </div>
        <Card>
          {docs === null ? null : docs.length === 0 ? (
            <div className="p-10 text-center text-sm text-muted-foreground">
              Nothing here yet. <Link href="/format" className="text-primary underline-offset-2 hover:underline">Format a document</Link> to get started.
            </div>
          ) : (
            <table className="w-full text-sm">
              <thead className="border-b text-left text-[12px] text-muted-foreground">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Document</th>
                  <th className="hidden px-4 py-2.5 font-medium md:table-cell">Template</th>
                  <th className="hidden px-4 py-2.5 font-medium sm:table-cell">Result</th>
                  <th className="px-4 py-2.5 font-medium">When</th>
                  <th className="px-4 py-2.5" />
                </tr>
              </thead>
              <tbody className="divide-y">
                {docs.map((d) => (
                  <tr key={d.id} className="hover:bg-muted/40">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2 font-medium">
                        {d.name}
                        {d.hasCopy && <Badge variant="secondary"><HardDrive /> Local copy</Badge>}
                      </div>
                      <div className="text-[12px] text-muted-foreground">{formatBytes(d.size)} · {d.words.toLocaleString()} words · {d.paragraphs} paragraphs</div>
                    </td>
                    <td className="hidden px-4 py-3 md:table-cell">{d.templateName}</td>
                    <td className="hidden px-4 py-3 text-[12.5px] text-muted-foreground sm:table-cell">{d.headings} headings · {d.changes} fixes</td>
                    <td className="px-4 py-3 text-[12.5px] text-muted-foreground whitespace-nowrap">{timeAgo(d.processedAt)}</td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <Button size="xs" variant="outline" disabled={!d.hasCopy} onClick={() => reopen(d)}><FolderOpen /> Open</Button>
                      <Button size="icon-xs" variant="ghost" aria-label="Remove" onClick={async () => { await recentRepository.remove(d.id); refresh(); }}><Trash2 /></Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>
      </div>
    </div>
  );
}
