"use client";
import * as React from "react";
import { ToggleGroup as TG } from "radix-ui";
import { cn } from "@/lib/utils";

function ToggleGroup({ className, ...props }: React.ComponentProps<typeof TG.Root>) {
  return <TG.Root className={cn("inline-flex items-center rounded-md border bg-card p-0.5 shadow-xs", className)} {...props} />;
}
function ToggleGroupItem({ className, ...props }: React.ComponentProps<typeof TG.Item>) {
  return (
    <TG.Item
      className={cn(
        "inline-flex h-7 min-w-7 items-center justify-center rounded-[5px] px-1.5 text-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground data-[state=on]:bg-accent data-[state=on]:text-accent-foreground [&_svg]:size-4 cursor-pointer outline-none focus-visible:ring-[3px] focus-visible:ring-ring/40",
        className,
      )}
      {...props}
    />
  );
}
export { ToggleGroup, ToggleGroupItem };
