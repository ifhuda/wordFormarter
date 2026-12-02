"use client";
import { useCallback, useRef, useState } from "react";
import { FileUp } from "lucide-react";
import { cn } from "@/lib/utils";
import { MAX_FILE_BYTES } from "@/lib/engine/validate";

export function Dropzone({
  onFiles,
  multiple = false,
  compact = false,
  disabled,
  children,
  className,
}: {
  onFiles: (files: File[]) => void;
  multiple?: boolean;
  compact?: boolean;
  disabled?: boolean;
  children?: React.ReactNode;
  className?: string;
}) {
  const [over, setOver] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const handle = useCallback(
    (list: FileList | null) => {
      if (!list || disabled) return;
      const files = Array.from(list);
      onFiles(multiple ? files : files.slice(0, 1));
    },
    [onFiles, multiple, disabled],
  );
  return (
    <div
      role="button"
      tabIndex={0}
      aria-label="Upload Word document"
      onClick={() => !disabled && input.current?.click()}
      onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && input.current?.click()}
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        handle(e.dataTransfer.files);
      }}
      className={cn(
        "group relative flex cursor-pointer flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed bg-card text-center transition-all outline-none focus-visible:ring-[3px] focus-visible:ring-ring/40",
        compact ? "p-6" : "p-10 sm:p-14",
        over ? "border-primary bg-accent/60 scale-[1.01]" : "border-input hover:border-primary/60 hover:bg-accent/30",
        disabled && "pointer-events-none opacity-60",
        className,
      )}
    >
      <input
        ref={input}
        type="file"
        hidden
        multiple={multiple}
        accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
        onChange={(e) => {
          handle(e.target.files);
          e.target.value = "";
        }}
      />
      {children ?? (
        <>
          <div className={cn("grid place-items-center rounded-2xl bg-primary/10 text-primary transition-transform group-hover:-translate-y-0.5", compact ? "size-11" : "size-14")}>
            <FileUp className={compact ? "size-5" : "size-6"} />
          </div>
          <div>
            <div className={cn("font-semibold", compact ? "text-sm" : "text-base")}>
              {multiple ? "Drop .docx files here" : "Drop your .docx here"} <span className="font-normal text-muted-foreground">or click to browse</span>
            </div>
            <div className="mt-1 text-xs text-muted-foreground">
              Word documents (.docx) up to {Math.round(MAX_FILE_BYTES / 1024 / 1024)} MB · the original file is never modified
            </div>
          </div>
        </>
      )}
    </div>
  );
}
