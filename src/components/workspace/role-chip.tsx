import { cn } from "@/lib/utils";
import type { BlockRole } from "@/lib/engine";

const SHORT: Record<BlockRole, string> = {
  title: "Title",
  subtitle: "Sub",
  heading1: "H1",
  heading2: "H2",
  heading3: "H3",
  heading4: "H4",
  heading5: "H5",
  heading6: "H6",
  normal: "¶",
  list: "List",
  caption: "Cap",
  toc: "TOC",
  figure: "Img",
  empty: "∅",
};

const COLOR: Record<BlockRole, string> = {
  title: "bg-violet-600 text-white",
  subtitle: "bg-violet-100 text-violet-700 dark:bg-violet-500/20 dark:text-violet-300",
  heading1: "bg-primary text-primary-foreground",
  heading2: "bg-primary/75 text-primary-foreground",
  heading3: "bg-primary/55 text-primary-foreground",
  heading4: "bg-primary/20 text-primary dark:text-primary",
  heading5: "bg-primary/14 text-primary",
  heading6: "bg-primary/10 text-primary",
  normal: "bg-muted text-muted-foreground",
  list: "bg-teal-100 text-teal-700 dark:bg-teal-500/20 dark:text-teal-300",
  caption: "bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300",
  toc: "bg-slate-200 text-slate-700 dark:bg-slate-500/20 dark:text-slate-300",
  figure: "bg-pink-100 text-pink-700 dark:bg-pink-500/20 dark:text-pink-300",
  empty: "bg-muted/60 text-muted-foreground/70",
};

export function RoleChip({ role, className }: { role: BlockRole; className?: string }) {
  return (
    <span className={cn("inline-flex h-5 min-w-8 shrink-0 items-center justify-center rounded px-1 text-[10.5px] font-semibold tabular-nums", COLOR[role], className)}>
      {SHORT[role]}
    </span>
  );
}

export function ConfidenceDot({ value }: { value: number }) {
  const c = value >= 0.85 ? "bg-success" : value >= 0.66 ? "bg-warning" : "bg-destructive";
  return <span title={`${Math.round(value * 100)}% confidence`} className={cn("inline-block size-1.5 shrink-0 rounded-full", c)} />;
}
