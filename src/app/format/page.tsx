"use client";
import Link from "next/link";
import { Layers } from "lucide-react";
import { useWorkspace } from "@/lib/store/workspace";
import { Workspace } from "@/components/workspace/workspace";
import { UploadStart } from "@/components/upload-start";
import { Button } from "@/components/ui/button";

export default function FormatPage() {
  const ready = useWorkspace((s) => s.status === "ready" && !!s.model);
  if (ready) return <Workspace />;
  return (
    <div className="scroll-thin h-full overflow-y-auto">
      <div className="mx-auto max-w-5xl px-5 py-10 sm:px-8">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-[12px] font-semibold tracking-wide text-primary uppercase">Step 1 of 8 · Upload</p>
            <h1 className="mt-1 text-2xl font-semibold tracking-tight">Format a document</h1>
            <p className="mt-1 text-sm text-muted-foreground">Upload a .docx — headings, lists, tables and sections are detected automatically.</p>
          </div>
          <Button asChild variant="outline" size="sm">
            <Link href="/format/batch"><Layers /> Batch processing</Link>
          </Button>
        </div>
        <UploadStart />
      </div>
    </div>
  );
}
