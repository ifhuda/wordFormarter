"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowRight, FileCheck2, FileSearch, History, LayoutTemplate, ListTree, ShieldCheck, SlidersHorizontal, Sparkles } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/misc";
import { Button } from "@/components/ui/button";
import { UploadStart } from "@/components/upload-start";
import { useTemplates } from "@/lib/store/templates";
import { useSettings } from "@/lib/store/settings";
import { recentRepository, type RecentDocument } from "@/lib/storage/db";
import { formatBytes } from "@/lib/engine/validate";
import { timeAgo } from "@/lib/utils";

const FLOW = [
  { icon: FileSearch, title: "Analyze", text: "Styles, typed numbering (BAB I, 1.1, A.) and visual cues are combined to find headings." },
  { icon: ListTree, title: "Review", text: "Check the outline, fix levels in one click, or apply a change to all similar paragraphs." },
  { icon: SlidersHorizontal, title: "Configure", text: "Pick a preset, tweak fonts, spacing, margins, headers, lists and tables." },
  { icon: FileCheck2, title: "Download", text: "Get a clean .docx with real Word styles — content verified unchanged." },
];

export default function Dashboard() {
  const templates = useTemplates((s) => s.templates);
  const processed = useSettings((s) => s.documentsProcessed);
  const [recent, setRecent] = useState<RecentDocument[]>([]);
  useEffect(() => {
    recentRepository.list().then(setRecent).catch(() => setRecent([]));
  }, []);
  const custom = templates.filter((t) => !t.builtIn).length;

  return (
    <div className="scroll-thin h-full overflow-y-auto">
      <div className="mx-auto max-w-6xl px-5 py-8 sm:px-8 lg:py-10">
        <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
          <div>
            <div className="mb-2 inline-flex items-center gap-1.5 rounded-full border bg-card px-2.5 py-1 text-[12px] text-muted-foreground">
              <Sparkles className="size-3.5 text-primary" /> Advanced formatting, simple configuration
            </div>
            <h1 className="text-[28px] leading-tight font-semibold tracking-tight">Make any Word document consistent in a few clicks</h1>
            <p className="mt-1.5 max-w-2xl text-[15px] text-muted-foreground">
              Upload a .docx, choose a template, confirm the detected headings and download a properly styled document — without retyping a single word.
            </p>
          </div>
        </div>

        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
          <Card className="p-5">
            <UploadStart />
          </Card>

          <div className="flex flex-col gap-4">
            <div className="grid grid-cols-2 gap-3">
              <Card className="p-4">
                <div className="text-2xl font-semibold tabular-nums">{processed}</div>
                <div className="text-[12px] text-muted-foreground">Documents formatted</div>
              </Card>
              <Card className="p-4">
                <div className="text-2xl font-semibold tabular-nums">{templates.length}</div>
                <div className="text-[12px] text-muted-foreground">Templates ({custom} custom)</div>
              </Card>
            </div>
            <Card>
              <CardHeader className="pb-2">
                <CardTitle>How it works</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3.5">
                {FLOW.map((f, i) => (
                  <div key={f.title} className="flex gap-3">
                    <div className="grid size-8 shrink-0 place-items-center rounded-lg bg-accent text-accent-foreground">
                      <f.icon className="size-4" />
                    </div>
                    <div>
                      <div className="text-[13px] font-semibold">{i + 1}. {f.title}</div>
                      <div className="text-[12.5px] leading-snug text-muted-foreground">{f.text}</div>
                    </div>
                  </div>
                ))}
              </CardContent>
            </Card>
            <Card className="p-4">
              <div className="flex items-center gap-2 text-[13px] font-semibold"><ShieldCheck className="size-4 text-success" /> Private by design</div>
              <p className="mt-1 text-[12.5px] text-muted-foreground">
                Processing runs in your browser. Every export is checked: text, paragraph order, tables, images, links and breaks must match the original or the file is discarded.
              </p>
            </Card>
          </div>
        </div>

        <div className="mt-8 grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader className="flex-row items-center justify-between">
              <CardTitle className="flex items-center gap-2"><History className="size-4 text-muted-foreground" /> Recent documents</CardTitle>
              <Button asChild size="xs" variant="ghost"><Link href="/recent">View all <ArrowRight /></Link></Button>
            </CardHeader>
            <CardContent>
              {recent.length === 0 ? (
                <p className="py-6 text-center text-sm text-muted-foreground">Documents you format will appear here (metadata only, unless you enable local copies in Settings).</p>
              ) : (
                <ul className="divide-y">
                  {recent.slice(0, 5).map((d) => (
                    <li key={d.id} className="flex items-center gap-3 py-2.5 text-sm">
                      <div className="grid size-8 place-items-center rounded-md bg-[#2b579a]/10 text-[11px] font-bold text-[#2b579a] dark:text-blue-300">W</div>
                      <div className="min-w-0 flex-1">
                        <div className="truncate font-medium">{d.name}</div>
                        <div className="text-[12px] text-muted-foreground">{d.templateName} · {d.headings} headings · {formatBytes(d.size)}</div>
                      </div>
                      <span className="text-[12px] text-muted-foreground">{timeAgo(d.processedAt)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="flex-row items-center justify-between">
              <CardTitle className="flex items-center gap-2"><LayoutTemplate className="size-4 text-muted-foreground" /> Templates</CardTitle>
              <Button asChild size="xs" variant="ghost"><Link href="/templates">Manage <ArrowRight /></Link></Button>
            </CardHeader>
            <CardContent>
              <ul className="divide-y">
                {templates.slice(0, 5).map((t) => (
                  <li key={t.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                    <div className="min-w-0">
                      <div className="truncate font-medium">{t.name}</div>
                      <div className="truncate text-[12px] text-muted-foreground">{t.description}</div>
                    </div>
                    <span className="shrink-0 text-[12px] text-muted-foreground" style={{ fontFamily: t.styles.normal.fontFamily }}>
                      {t.styles.normal.fontFamily} {t.styles.normal.fontSize}pt
                    </span>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
