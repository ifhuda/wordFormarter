"use client";
import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { Spinner } from "@/components/ui/misc";

export interface DocxPreviewHandle {
  scrollToText: (text: string) => boolean;
}

function norm(s: string) {
  return s.replace(/\s+/g, " ").trim();
}

/**
 * Renders a .docx with docx-preview. Rendering happens into an off-screen
 * container first and is swapped in when done, so the view doesn't flash.
 */
export const DocxPreview = forwardRef<DocxPreviewHandle, { bytes: Uint8Array | null; zoom: number; className?: string; label?: string }>(
  function DocxPreview({ bytes, zoom, className, label }, ref) {
    const host = useRef<HTMLDivElement>(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const seq = useRef(0);

    useEffect(() => {
      if (!bytes || !host.current) return;
      const my = ++seq.current;
      setBusy(true);
      setError(null);
      (async () => {
        try {
          const { renderAsync } = await import("docx-preview");
          const staging = document.createElement("div");
          const style = document.createElement("div");
          await renderAsync(new Blob([bytes as BlobPart]), staging, style, {
            className: "docx",
            inWrapper: true,
            breakPages: true,
            ignoreLastRenderedPageBreak: true,
            renderHeaders: true,
            renderFooters: true,
            renderFootnotes: true,
            renderEndnotes: true,
            useBase64URL: true,
            experimental: true,
          });
          if (my !== seq.current || !host.current) return;
          const scroll = host.current.parentElement?.scrollTop ?? 0;
          host.current.replaceChildren(style, ...Array.from(staging.childNodes));
          if (host.current.parentElement) host.current.parentElement.scrollTop = scroll;
        } catch (e) {
          if (my === seq.current) setError((e as Error).message || "Preview failed");
        } finally {
          if (my === seq.current) setBusy(false);
        }
      })();
    }, [bytes]);

    useImperativeHandle(ref, () => ({
      scrollToText(text: string) {
        const root = host.current;
        if (!root) return false;
        const target = norm(text).slice(0, 60);
        if (!target) return false;
        const candidates = Array.from(root.querySelectorAll("section.docx article p, section.docx > article > *")) as HTMLElement[];
        const el =
          candidates.find((p) => norm(p.textContent ?? "") === norm(text)) ??
          candidates.find((p) => norm(p.textContent ?? "").startsWith(target));
        if (!el) return false;
        el.scrollIntoView({ behavior: "smooth", block: "center" });
        el.classList.remove("swf-flash");
        void el.offsetWidth;
        el.classList.add("swf-flash");
        return true;
      },
    }));

    return (
      <div className={cn("relative", className)}>
        {label && (
          <div className="sticky top-0 z-10 mx-auto w-fit rounded-b-md bg-foreground/80 px-2 py-0.5 text-[11px] font-medium text-background backdrop-blur">
            {label}
          </div>
        )}
        <div ref={host} className="docx-canvas" style={{ zoom }} />
        {busy && (
          <div className="pointer-events-none absolute top-3 right-4 flex items-center gap-2 rounded-full border bg-card/95 px-3 py-1 text-xs text-muted-foreground shadow-sm">
            <Spinner className="size-3" /> Rendering
          </div>
        )}
        {error && <div className="m-6 rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">Preview error: {error}</div>}
      </div>
    );
  },
);
