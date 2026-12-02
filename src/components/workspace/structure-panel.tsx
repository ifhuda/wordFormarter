"use client";
import { useMemo, useState } from "react";
import { AlertTriangle, CheckCircle2, Info, PencilLine, Sparkles, Table2, Wand2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/misc";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { Select, SelectContent, SelectItem, SelectTrigger } from "@/components/ui/select";
import { ASSIGNABLE_ROLES, headingLevelOf, ROLE_LABELS, type BlockRole, type ElementKey, type Issue } from "@/lib/engine";
import { useWorkspace } from "@/lib/store/workspace";
import { ConfidenceDot, RoleChip } from "./role-chip";

const ELEMENT_ROWS: Array<{ key: ElementKey; roles: BlockRole[] }> = [
  { key: "title", roles: ["title"] },
  { key: "subtitle", roles: ["subtitle"] },
  { key: "heading1", roles: ["heading1"] },
  { key: "heading2", roles: ["heading2"] },
  { key: "heading3", roles: ["heading3"] },
  { key: "heading4", roles: ["heading4"] },
  { key: "heading5", roles: ["heading5"] },
  { key: "heading6", roles: ["heading6"] },
  { key: "normal", roles: ["normal"] },
  { key: "list", roles: ["list"] },
  { key: "caption", roles: ["caption"] },
];

export function StructurePanel({
  issues,
  onAutoFix,
  onLocate,
}: {
  issues: Issue[];
  onAutoFix: () => void;
  onLocate: (text: string) => void;
}) {
  const model = useWorkspace((s) => s.model)!;
  const overrides = useWorkspace((s) => s.overrides);
  const selection = useWorkspace((s) => s.selection);
  const select = useWorkspace((s) => s.select);
  const setRole = useWorkspace((s) => s.setRole);
  const resetRoles = useWorkspace((s) => s.resetRoles);
  const reviewed = useWorkspace((s) => s.structureReviewed);
  const markReviewed = useWorkspace((s) => s.markReviewed);
  const [showAll, setShowAll] = useState(false);
  const [mode, setMode] = useState<"auto" | "manual">(Object.keys(overrides).length ? "manual" : "auto");
  const [tab, setTab] = useState("outline");

  const roleOf = (i: number) => overrides[i] ?? model.paragraphs[i].detected.role;
  const counts = useMemo(() => {
    const c: Partial<Record<BlockRole, number>> = {};
    for (const p of model.paragraphs) {
      const r = overrides[p.index] ?? p.detected.role;
      c[r] = (c[r] ?? 0) + 1;
    }
    return c;
  }, [model, overrides]);

  const rows = useMemo(() => {
    return model.paragraphs.filter((p) => {
      const r = overrides[p.index] ?? p.detected.role;
      if (showAll) return r !== "empty";
      return r === "title" || r === "subtitle" || headingLevelOf(r) !== null || overrides[p.index] !== undefined || (p.detected.confidence < 0.66 && r !== "normal");
    });
  }, [model, overrides, showAll]);

  const overrideCount = Object.keys(overrides).length;
  const warnCount = issues.filter((i) => i.severity !== "info").length;
  const fixable = issues.filter((i) => i.fix && i.type !== "long-heading" && i.type !== "multiple-titles").length;

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="border-b px-4 pt-3 pb-3">
        <div className="flex items-center justify-between">
          <h2 className="text-[13px] font-semibold">Document Structure</h2>
          {reviewed ? (
            <Badge variant="success"><CheckCircle2 /> Reviewed</Badge>
          ) : (
            <Button size="xs" variant="ghost" className="text-primary" onClick={markReviewed}>
              <CheckCircle2 /> Looks good
            </Button>
          )}
        </div>
        {/* Elements */}
        <div className="mt-2.5 grid grid-cols-2 gap-1">
          {ELEMENT_ROWS.filter((e) => e.key.startsWith("heading") ? true : (counts[e.roles[0]] ?? 0) > 0 || e.key === "normal" || e.key === "title").map((e) => {
            const n = e.roles.reduce((a, r) => a + (counts[r] ?? 0), 0);
            const active = selection.kind === "element" && selection.key === e.key;
            return (
              <button
                key={e.key}
                onClick={() => select({ kind: "element", key: e.key })}
                className={cn(
                  "flex items-center gap-2 rounded-md px-1.5 py-1 text-left text-[12px] transition-colors hover:bg-accent cursor-pointer",
                  active && "bg-accent text-accent-foreground ring-1 ring-primary/30",
                  n === 0 && !active && "opacity-50",
                )}
              >
                <RoleChip role={e.roles[0]} />
                <span className="flex-1 truncate">{e.key === "normal" ? "Normal" : ROLE_LABELS[e.roles[0]]}</span>
                <span className="tabular-nums text-muted-foreground">{n}</span>
              </button>
            );
          })}
          <button
            onClick={() => select({ kind: "table" })}
            className={cn(
              "flex items-center gap-2 rounded-md px-1.5 py-1 text-left text-[12px] hover:bg-accent cursor-pointer",
              selection.kind === "table" && "bg-accent ring-1 ring-primary/30",
              model.stats.tables === 0 && "opacity-50",
            )}
          >
            <span className="inline-flex h-5 min-w-8 items-center justify-center rounded bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300"><Table2 className="size-3" /></span>
            <span className="flex-1">Tables</span>
            <span className="tabular-nums text-muted-foreground">{model.stats.tables}</span>
          </button>
        </div>
      </div>

      <Tabs value={tab} onValueChange={setTab} className="min-h-0 flex-1 gap-0">
        <div className="flex items-center justify-between gap-2 px-4 pt-3">
          <TabsList className="w-full">
            <TabsTrigger value="outline">Outline</TabsTrigger>
            <TabsTrigger value="issues">
              Issues
              {issues.length > 0 && <span className={cn("rounded-full px-1.5 text-[10px] font-semibold", warnCount ? "bg-warning/25" : "bg-muted-foreground/15")}>{issues.length}</span>}
            </TabsTrigger>
          </TabsList>
        </div>

        <TabsContent value="outline" className="flex min-h-0 flex-col">
          <div className="flex flex-wrap items-center gap-2 px-4 py-2.5">
            <ToggleGroup type="single" value={mode} onValueChange={(v) => v && setMode(v as "auto" | "manual")} className="text-xs">
              <ToggleGroupItem value="auto" className="px-2 text-[12px]"><Sparkles className="size-3.5" /> Automatic</ToggleGroupItem>
              <ToggleGroupItem value="manual" className="px-2 text-[12px]"><PencilLine className="size-3.5" /> Manual review</ToggleGroupItem>
            </ToggleGroup>
            <label className="ml-auto flex cursor-pointer items-center gap-1.5 text-[12px] text-muted-foreground">
              <input type="checkbox" checked={showAll} onChange={(e) => setShowAll(e.target.checked)} className="accent-[var(--primary)]" />
              All paragraphs
            </label>
          </div>
          {overrideCount > 0 && (
            <div className="mx-4 mb-2 flex items-center justify-between rounded-md bg-accent px-2.5 py-1.5 text-[12px] text-accent-foreground">
              <span>{overrideCount} manual change{overrideCount > 1 ? "s" : ""}</span>
              <button className="font-medium underline-offset-2 hover:underline cursor-pointer" onClick={resetRoles}>Revert to automatic</button>
            </div>
          )}
          <div className="scroll-thin min-h-0 flex-1 overflow-y-auto px-2 pb-4">
            {rows.length === 0 && <p className="px-3 py-8 text-center text-sm text-muted-foreground">No headings detected. Switch to <b>All paragraphs</b> and assign roles manually.</p>}
            {rows.map((p) => {
              const role = roleOf(p.index);
              const lvl = headingLevelOf(role) ?? (role === "title" || role === "subtitle" ? 0 : 6.5);
              const active = selection.kind === "paragraph" && selection.index === p.index;
              const changed = overrides[p.index] !== undefined;
              return (
                <div
                  key={p.id}
                  onClick={() => {
                    select({ kind: "paragraph", index: p.index });
                    onLocate(p.text);
                  }}
                  className={cn(
                    "group flex cursor-pointer items-center gap-2 rounded-md py-1 pr-1.5 text-[12.5px] hover:bg-accent/70",
                    active && "bg-accent ring-1 ring-primary/30",
                  )}
                  style={{ paddingLeft: 6 + Math.min(lvl, 6) * 10 }}
                >
                  <RoleChip role={role} />
                  <span className={cn("min-w-0 flex-1 truncate", role === "normal" || role === "list" ? "text-muted-foreground" : "font-medium")} title={p.text}>
                    {p.text.trim() || <i className="text-muted-foreground">(empty)</i>}
                  </span>
                  {changed ? <PencilLine className="size-3 shrink-0 text-primary" /> : <ConfidenceDot value={p.detected.confidence} />}
                  {mode === "manual" && (
                    <Select value={role} onValueChange={(v) => setRole(p.index, v as BlockRole)}>
                      <SelectTrigger onClick={(e) => e.stopPropagation()} size="sm" className="h-6 w-[74px] shrink-0 px-1.5 text-[11px]" aria-label="Change role">
                        <span className="truncate">{ROLE_LABELS[role].replace("Heading ", "H").replace("Normal Text", "Normal")}</span>
                      </SelectTrigger>
                      <SelectContent>
                        {ASSIGNABLE_ROLES.map((r) => (
                          <SelectItem key={r} value={r}>{ROLE_LABELS[r]}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                </div>
              );
            })}
          </div>
        </TabsContent>

        <TabsContent value="issues" className="flex min-h-0 flex-col">
          <div className="flex items-center justify-between px-4 py-2.5">
            <span className="text-[12px] text-muted-foreground">{issues.length ? `${issues.length} finding${issues.length > 1 ? "s" : ""}` : "No issues found"}</span>
            <Button size="xs" variant="outline" disabled={fixable === 0} onClick={onAutoFix}>
              <Wand2 /> Smart auto-fix {fixable > 0 && `(${fixable})`}
            </Button>
          </div>
          <div className="scroll-thin min-h-0 flex-1 space-y-1.5 overflow-y-auto px-3 pb-4">
            {issues.length === 0 && (
              <div className="flex flex-col items-center gap-2 px-4 py-10 text-center text-sm text-muted-foreground">
                <CheckCircle2 className="size-8 text-success" />
                Hierarchy and formatting look consistent.
              </div>
            )}
            {issues.map((i) => {
              const p = model.paragraphs[i.paragraphIndex];
              return (
                <div
                  key={i.id}
                  onClick={() => {
                    select({ kind: "paragraph", index: i.paragraphIndex });
                    onLocate(p.text);
                  }}
                  className="cursor-pointer rounded-lg border bg-card p-2.5 text-[12px] hover:border-primary/40"
                >
                  <div className="flex gap-2">
                    {i.severity === "info" ? <Info className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" /> : <AlertTriangle className="mt-0.5 size-3.5 shrink-0 text-warning" />}
                    <div className="min-w-0 flex-1">
                      <div className="leading-snug">{i.message}</div>
                      {i.suggestion && <div className="mt-0.5 text-muted-foreground">{i.suggestion}</div>}
                    </div>
                  </div>
                  {i.fix && (
                    <div className="mt-2 flex justify-end">
                      <Button
                        size="xs"
                        variant="secondary"
                        onClick={(e) => {
                          e.stopPropagation();
                          setRole(i.paragraphIndex, i.fix!.role);
                        }}
                      >
                        Set as {ROLE_LABELS[i.fix.role]}
                      </Button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}
