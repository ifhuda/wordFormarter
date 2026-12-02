"use client";
import { Bold, Italic, RotateCcw, Strikethrough, Underline, Wand2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/accordion";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { Tooltip } from "@/components/ui/tooltip";
import { AlignmentToggle, ColorField, Field, FontSelect, LengthField, LineSpacingField, NumberField, SimpleSelect, SwitchRow } from "@/components/form-controls";
import {
  applyHeadingPreset,
  applyToAllHeadings,
  ELEMENT_LABELS,
  getPreset,
  HEADING_PRESETS,
  type ElementKey,
  type FormattingTemplate,
  type TextStyle,
} from "@/lib/engine";
import type { LengthUnit } from "@/lib/engine/template/units";
import { ChevronRight } from "lucide-react";

export type TemplateUpdater = (fn: (t: FormattingTemplate) => void, tag?: string) => void;

export function StylePreviewLine({ s, text }: { s: TextStyle; text: string }) {
  return (
    <div
      className="truncate rounded-md border bg-white px-3 py-2 text-black"
      style={{
        fontFamily: s.fontFamily,
        fontSize: `${Math.min(s.fontSize, 22) * 1.1}px`,
        fontWeight: s.bold ? 700 : 400,
        fontStyle: s.italic ? "italic" : "normal",
        textDecoration: [s.underline && "underline", s.strike && "line-through"].filter(Boolean).join(" ") || "none",
        textTransform: s.allCaps ? "uppercase" : "none",
        color: `#${s.color}`,
        textAlign: s.alignment === "justify" ? "left" : s.alignment,
        letterSpacing: s.characterSpacing ? `${s.characterSpacing}pt` : undefined,
      }}
    >
      {text}
    </div>
  );
}

export function StyleEditor({
  template,
  element,
  update,
  unit,
  docFonts,
  onElementChange,
}: {
  template: FormattingTemplate;
  element: ElementKey;
  update: TemplateUpdater;
  unit: LengthUnit;
  docFonts?: string[];
  onElementChange?: (k: ElementKey) => void;
}) {
  const s = template.styles[element];
  const isHeading = element.startsWith("heading");
  const set = <K extends keyof TextStyle>(k: K, v: TextStyle[K]) =>
    update((t) => {
      t.styles[element][k] = v;
    }, `styles.${element}.${String(k)}`);

  const resetElement = () => {
    const base = template.builtIn ? getPreset(template.id) : getPreset("professional-standard");
    if (!base) return;
    update((t) => {
      t.styles[element] = JSON.parse(JSON.stringify(base.styles[element]));
    });
  };

  const emph: string[] = [s.bold && "bold", s.italic && "italic", s.underline && "underline", s.strike && "strike"].filter(Boolean) as string[];

  return (
    <div className="flex flex-col gap-4">
      {onElementChange && (
        <Field label="Element">
          <SimpleSelect
            ariaLabel="Element"
            value={element}
            onChange={onElementChange}
            options={(Object.keys(ELEMENT_LABELS) as ElementKey[]).map((k) => [k, ELEMENT_LABELS[k]])}
          />
        </Field>
      )}

      <StylePreviewLine s={s} text={ELEMENT_LABELS[element] === "Normal Text" ? "The quick brown fox jumps over the lazy dog." : `${ELEMENT_LABELS[element]} sample`} />

      {isHeading && (
        <div className="flex items-center gap-2 rounded-lg border border-dashed bg-muted/40 p-2">
          <Wand2 className="size-4 shrink-0 text-primary" />
          <span className="text-[12px] text-muted-foreground">Heading preset</span>
          <SimpleSelect<string>
            className="ml-auto h-7 w-40 text-xs"
            ariaLabel="Heading preset"
            value=""
            placeholder="Choose…"
            onChange={(id) => update((t) => Object.assign(t, applyHeadingPreset(t, id)))}
            options={HEADING_PRESETS.map((h) => [h.id, h.name])}
          />
        </div>
      )}

      <div className="text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">Quick settings</div>
      <div className="grid grid-cols-[1fr_96px] gap-2">
        <Field label="Font family">
          <FontSelect value={s.fontFamily} onChange={(v) => set("fontFamily", v)} extra={docFonts} />
        </Field>
        <Field label="Size">
          <NumberField ariaLabel="Font size" value={s.fontSize} onChange={(v) => set("fontSize", v)} step={0.5} min={4} max={96} suffix="pt" />
        </Field>
      </div>

      <div className="flex flex-wrap items-end gap-3">
        <Field label="Style">
          <ToggleGroup
            type="multiple"
            value={emph}
            onValueChange={(v) =>
              update((t) => {
                const st = t.styles[element];
                st.bold = v.includes("bold");
                st.italic = v.includes("italic");
                st.underline = v.includes("underline");
                st.strike = v.includes("strike");
              })
            }
          >
            <Tooltip content="Bold">
              <ToggleGroupItem value="bold" aria-label="Bold"><Bold /></ToggleGroupItem>
            </Tooltip>
            <Tooltip content="Italic">
              <ToggleGroupItem value="italic" aria-label="Italic"><Italic /></ToggleGroupItem>
            </Tooltip>
            <Tooltip content="Underline">
              <ToggleGroupItem value="underline" aria-label="Underline"><Underline /></ToggleGroupItem>
            </Tooltip>
            <Tooltip content="Strikethrough">
              <ToggleGroupItem value="strike" aria-label="Strikethrough"><Strikethrough /></ToggleGroupItem>
            </Tooltip>
          </ToggleGroup>
        </Field>
        <Field label="Alignment">
          <AlignmentToggle value={s.alignment} onChange={(v) => set("alignment", v)} />
        </Field>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <Field label="Font color">
          <ColorField value={s.color} onChange={(v) => set("color", v)} />
        </Field>
        <Field label="Line spacing" className="col-span-2">
          <LineSpacingField value={s.lineSpacing} onChange={(v) => set("lineSpacing", v)} />
        </Field>
        <Field label="Spacing before">
          <NumberField ariaLabel="Spacing before" value={s.spacingBefore} onChange={(v) => set("spacingBefore", v)} step={1} max={200} suffix="pt" />
        </Field>
        <Field label="Spacing after">
          <NumberField ariaLabel="Spacing after" value={s.spacingAfter} onChange={(v) => set("spacingAfter", v)} step={1} max={200} suffix="pt" />
        </Field>
      </div>

      {(isHeading || element === "title" || element === "subtitle") && (
        <div className="rounded-lg border px-3 py-1">
          <SwitchRow label="Keep with next" checked={s.keepWithNext} onChange={(v) => set("keepWithNext", v)} hint="Never strand a heading at the bottom of a page" />
          <SwitchRow label="Page break before" checked={s.pageBreakBefore} onChange={(v) => set("pageBreakBefore", v)} />
        </div>
      )}

      <Collapsible>
        <CollapsibleTrigger className="group flex w-full items-center gap-1.5 text-[11px] font-semibold tracking-wide text-muted-foreground uppercase hover:text-foreground cursor-pointer">
          <ChevronRight className="size-3.5 transition-transform group-data-[state=open]:rotate-90" />
          Advanced settings
        </CollapsibleTrigger>
        <CollapsibleContent className="mt-3 flex flex-col gap-3">
          <div className="grid grid-cols-2 gap-2">
            <Field label="Indent left">
              <LengthField ariaLabel="Indent left" cm={s.indentLeft} unit={unit} onChange={(v) => set("indentLeft", v)} />
            </Field>
            <Field label="Indent right">
              <LengthField ariaLabel="Indent right" cm={s.indentRight} unit={unit} onChange={(v) => set("indentRight", v)} />
            </Field>
            <Field label="Special indent">
              <SimpleSelect
                ariaLabel="Special indent"
                value={s.hanging > 0 ? "hanging" : s.firstLine > 0 ? "firstLine" : "none"}
                onChange={(v) =>
                  update((t) => {
                    const st = t.styles[element];
                    if (v === "none") (st.firstLine = 0), (st.hanging = 0);
                    if (v === "firstLine") (st.firstLine = st.firstLine || st.hanging || 1.27), (st.hanging = 0);
                    if (v === "hanging") (st.hanging = st.hanging || st.firstLine || 1.27), (st.firstLine = 0);
                  })
                }
                options={[
                  ["none", "None"],
                  ["firstLine", "First line"],
                  ["hanging", "Hanging"],
                ]}
              />
            </Field>
            <Field label="By">
              <LengthField
                ariaLabel="Special indent amount"
                cm={s.hanging > 0 ? s.hanging : s.firstLine}
                unit={unit}
                onChange={(v) => (s.hanging > 0 ? set("hanging", v) : set("firstLine", v))}
              />
            </Field>
            <Field label="Character spacing">
              <NumberField ariaLabel="Character spacing" value={s.characterSpacing} onChange={(v) => set("characterSpacing", v)} step={0.1} min={-5} max={20} suffix="pt" />
            </Field>
            {isHeading && (
              <Field label="Outline level">
                <div className="flex h-8 items-center rounded-md border bg-muted/50 px-3 text-[13px] text-muted-foreground">Level {element.slice(-1)}</div>
              </Field>
            )}
          </div>
          <div className="rounded-lg border px-3 py-1">
            <SwitchRow label="All caps" checked={s.allCaps} onChange={(v) => set("allCaps", v)} />
            <SwitchRow label="Keep lines together" checked={s.keepLinesTogether} onChange={(v) => set("keepLinesTogether", v)} />
            {!(isHeading || element === "title" || element === "subtitle") && (
              <>
                <SwitchRow label="Keep with next" checked={s.keepWithNext} onChange={(v) => set("keepWithNext", v)} />
                <SwitchRow label="Page break before" checked={s.pageBreakBefore} onChange={(v) => set("pageBreakBefore", v)} />
              </>
            )}
          </div>
        </CollapsibleContent>
      </Collapsible>

      <div className="flex flex-wrap gap-2 border-t pt-3">
        <Button size="xs" variant="outline" onClick={resetElement}>
          <RotateCcw /> Reset to default
        </Button>
        {(isHeading || element === "normal") && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button size="xs" variant="outline">
                Apply to all headings…
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start">
              <DropdownMenuLabel>Copy from {ELEMENT_LABELS[element]} to Heading 1–6</DropdownMenuLabel>
              <DropdownMenuItem onClick={() => update((t) => Object.assign(t, applyToAllHeadings(t, element, ["fontFamily"])))}>Font family</DropdownMenuItem>
              <DropdownMenuItem onClick={() => update((t) => Object.assign(t, applyToAllHeadings(t, element, ["color"])))}>Font color</DropdownMenuItem>
              <DropdownMenuItem onClick={() => update((t) => Object.assign(t, applyToAllHeadings(t, element, ["alignment"])))}>Alignment</DropdownMenuItem>
              <DropdownMenuItem onClick={() => update((t) => Object.assign(t, applyToAllHeadings(t, element, ["spacingBefore", "spacingAfter", "lineSpacing"])))}>Spacing</DropdownMenuItem>
              <DropdownMenuItem onClick={() => update((t) => Object.assign(t, applyToAllHeadings(t, element, ["keepWithNext", "keepLinesTogether", "pageBreakBefore"])))}>Pagination options</DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                onClick={() =>
                  update((t) =>
                    Object.assign(t, applyToAllHeadings(t, element, ["fontFamily", "color", "alignment", "spacingBefore", "spacingAfter", "lineSpacing", "keepWithNext", "keepLinesTogether"])),
                  )
                }
              >
                Everything except size & weight
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>
    </div>
  );
}
