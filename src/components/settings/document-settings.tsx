"use client";
import { FileText, LayoutPanelTop, ListOrdered, Settings2, Table2 } from "lucide-react";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Input } from "@/components/ui/input";
import { ColorField, Field, FontSelect, LengthField, NumberField, SimpleSelect, SwitchRow } from "@/components/form-controls";
import type { FormattingTemplate, PaperSize, TableBorder, NumberFormat, PageNumberFormat } from "@/lib/engine";
import { PAPER_SIZES, type LengthUnit } from "@/lib/engine/template/units";
import type { TemplateUpdater } from "./style-editor";

export type DocSection = "page" | "headerFooter" | "lists" | "tables" | "options";

export function DocumentSettings({
  template: t,
  update,
  unit,
  open,
  onOpenChange,
  docFonts,
  mixedOrientation,
}: {
  template: FormattingTemplate;
  update: TemplateUpdater;
  unit: LengthUnit;
  open: string[];
  onOpenChange: (v: string[]) => void;
  docFonts?: string[];
  mixedOrientation?: boolean;
}) {
  const hf = t.headerFooter;
  return (
    <Accordion type="multiple" value={open} onValueChange={onOpenChange} className="-mt-1">
      {/* ---------------- Page ---------------- */}
      <AccordionItem value="page">
        <AccordionTrigger>
          <span className="flex items-center gap-2"><FileText className="size-4 text-muted-foreground" /> Page setup</span>
        </AccordionTrigger>
        <AccordionContent className="flex flex-col gap-3">
          <div className="grid grid-cols-2 gap-2">
            <Field label="Paper size">
              <SimpleSelect<PaperSize>
                ariaLabel="Paper size"
                value={t.page.paperSize}
                onChange={(v) =>
                  update((x) => {
                    x.page.paperSize = v;
                    if (v !== "Custom") (x.page.width = PAPER_SIZES[v].w), (x.page.height = PAPER_SIZES[v].h);
                  })
                }
                options={[...(Object.keys(PAPER_SIZES) as PaperSize[]).map((k) => [k, k] as [PaperSize, string]), ["Custom", "Custom"]]}
              />
            </Field>
            <Field label="Orientation">
              <SimpleSelect
                ariaLabel="Orientation"
                value={t.page.orientation}
                onChange={(v) => update((x) => void (x.page.orientation = v))}
                options={[
                  ["portrait", "Portrait"],
                  ["landscape", "Landscape"],
                ]}
              />
            </Field>
            {t.page.paperSize === "Custom" && (
              <>
                <Field label="Width">
                  <LengthField ariaLabel="Paper width" cm={t.page.width} unit={unit} min={5} max={120} onChange={(v) => update((x) => void (x.page.width = v), "page.width")} />
                </Field>
                <Field label="Height">
                  <LengthField ariaLabel="Paper height" cm={t.page.height} unit={unit} min={5} max={120} onChange={(v) => update((x) => void (x.page.height = v), "page.height")} />
                </Field>
              </>
            )}
          </div>
          <div className="text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">Margins</div>
          <div className="grid grid-cols-2 gap-2">
            {(["top", "bottom", "left", "right", "gutter"] as const).map((k) => (
              <Field key={k} label={k[0].toUpperCase() + k.slice(1)}>
                <LengthField ariaLabel={`Margin ${k}`} cm={t.page.margins[k]} unit={unit} max={10} onChange={(v) => update((x) => void (x.page.margins[k] = v), `page.margins.${k}`)} />
              </Field>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Field label="Header distance">
              <LengthField ariaLabel="Header distance" cm={t.page.headerDistance} unit={unit} max={10} onChange={(v) => update((x) => void (x.page.headerDistance = v), "page.headerDistance")} />
            </Field>
            <Field label="Footer distance">
              <LengthField ariaLabel="Footer distance" cm={t.page.footerDistance} unit={unit} max={10} onChange={(v) => update((x) => void (x.page.footerDistance = v), "page.footerDistance")} />
            </Field>
          </div>
          <SwitchRow
            label="Keep landscape sections"
            hint={mixedOrientation ? "This document mixes portrait and landscape pages." : "Only matters when a document mixes orientations."}
            checked={t.page.keepMixedOrientation}
            onChange={(v) => update((x) => void (x.page.keepMixedOrientation = v))}
          />
        </AccordionContent>
      </AccordionItem>

      {/* ---------------- Header & footer ---------------- */}
      <AccordionItem value="headerFooter">
        <AccordionTrigger>
          <span className="flex items-center gap-2"><LayoutPanelTop className="size-4 text-muted-foreground" /> Header &amp; footer</span>
        </AccordionTrigger>
        <AccordionContent className="flex flex-col gap-3">
          <SimpleSelect
            ariaLabel="Header and footer mode"
            value={hf.mode}
            onChange={(v) => update((x) => void (x.headerFooter.mode = v))}
            options={[
              ["preserve", "Keep the document's own header/footer"],
              ["replace", "Replace with the settings below"],
            ]}
          />
          {hf.mode === "replace" && (
            <>
              <div className="grid grid-cols-[1fr_auto] gap-2">
                <Field label="Header text">
                  <Input className="h-8 text-[13px]" value={hf.headerText} placeholder="e.g. Company name" onChange={(e) => update((x) => void (x.headerFooter.headerText = e.target.value), "hf.headerText")} />
                </Field>
                <Field label="Align">
                  <SimpleSelect className="w-24" value={hf.headerAlignment} onChange={(v) => update((x) => void (x.headerFooter.headerAlignment = v))} options={[["left", "Left"], ["center", "Center"], ["right", "Right"]]} />
                </Field>
                <Field label="Footer text">
                  <Input className="h-8 text-[13px]" value={hf.footerText} placeholder="e.g. Confidential" onChange={(e) => update((x) => void (x.headerFooter.footerText = e.target.value), "hf.footerText")} />
                </Field>
                <Field label="Align">
                  <SimpleSelect className="w-24" value={hf.footerAlignment} onChange={(v) => update((x) => void (x.headerFooter.footerAlignment = v))} options={[["left", "Left"], ["center", "Center"], ["right", "Right"]]} />
                </Field>
              </div>
              <div className="rounded-lg border px-3 py-1">
                <SwitchRow label="Page numbers" checked={hf.pageNumber.enabled} onChange={(v) => update((x) => void (x.headerFooter.pageNumber.enabled = v))} />
              </div>
              {hf.pageNumber.enabled && (
                <div className="grid grid-cols-2 gap-2">
                  <Field label="Position">
                    <SimpleSelect value={hf.pageNumber.position} onChange={(v) => update((x) => void (x.headerFooter.pageNumber.position = v))} options={[["header", "Header"], ["footer", "Footer"]]} />
                  </Field>
                  <Field label="Alignment">
                    <SimpleSelect value={hf.pageNumber.alignment} onChange={(v) => update((x) => void (x.headerFooter.pageNumber.alignment = v))} options={[["left", "Left"], ["center", "Center"], ["right", "Right"]]} />
                  </Field>
                  <Field label="Format" className="col-span-2">
                    <SimpleSelect<PageNumberFormat>
                      value={hf.pageNumber.format}
                      onChange={(v) => update((x) => void (x.headerFooter.pageNumber.format = v))}
                      options={[
                        ["n", "1"],
                        ["page-n", "Page 1"],
                        ["page-n-of-N", "Page 1 of 10"],
                        ["n-of-N", "1 / 10"],
                        ["dash-n-dash", "- 1 -"],
                      ]}
                    />
                  </Field>
                </div>
              )}
              <div className="rounded-lg border px-3 py-1">
                <SwitchRow label="Different first page" hint="No header/footer on the cover page" checked={hf.differentFirstPage} onChange={(v) => update((x) => void (x.headerFooter.differentFirstPage = v))} />
                <SwitchRow label="Different odd & even pages" hint="Even pages mirror the alignment" checked={hf.differentOddEven} onChange={(v) => update((x) => void (x.headerFooter.differentOddEven = v))} />
              </div>
              <Field label="Header/footer font size">
                <NumberField value={hf.fontSize} min={6} max={20} step={0.5} suffix="pt" onChange={(v) => update((x) => void (x.headerFooter.fontSize = v), "hf.fontSize")} />
              </Field>
            </>
          )}
        </AccordionContent>
      </AccordionItem>

      {/* ---------------- Lists ---------------- */}
      <AccordionItem value="lists">
        <AccordionTrigger>
          <span className="flex items-center gap-2"><ListOrdered className="size-4 text-muted-foreground" /> Lists &amp; numbering</span>
        </AccordionTrigger>
        <AccordionContent className="flex flex-col gap-3">
          <div className="grid grid-cols-2 gap-2">
            <Field label="Bullet style">
              <SimpleSelect
                value={t.list.bulletChar}
                onChange={(v) => update((x) => void (x.list.bulletChar = v))}
                options={[["preserve", "Keep original"], ["•", "•  Bullet"], ["◦", "◦  Circle"], ["▪", "▪  Square"], ["–", "–  Dash"], ["➢", "➢  Arrow"], ["✓", "✓  Check"]]}
              />
            </Field>
            <Field label="Numbering style">
              <SimpleSelect<NumberFormat>
                value={t.list.numberFormat}
                onChange={(v) => update((x) => void (x.list.numberFormat = v))}
                options={[["preserve", "Keep original"], ["decimal", "1, 2, 3"], ["lowerLetter", "a, b, c"], ["upperLetter", "A, B, C"], ["lowerRoman", "i, ii, iii"], ["upperRoman", "I, II, III"]]}
              />
            </Field>
            <Field label="Indent per level" hint="0 keeps the document's own indentation">
              <LengthField cm={t.list.indentPerLevel} unit={unit} max={5} onChange={(v) => update((x) => void (x.list.indentPerLevel = v), "list.indent")} />
            </Field>
            <Field label="Hanging">
              <LengthField cm={t.list.hanging} unit={unit} max={5} onChange={(v) => update((x) => void (x.list.hanging = v), "list.hanging")} />
            </Field>
            <Field label="Space after item">
              <NumberField value={t.styles.list.spacingAfter} max={48} suffix="pt" onChange={(v) => update((x) => void (x.styles.list.spacingAfter = v), "list.spacing")} />
            </Field>
          </div>
          <Field label="Heading numbering (multilevel)">
            <SimpleSelect
              value={t.list.headingNumbering}
              onChange={(v) => update((x) => void (x.list.headingNumbering = v))}
              options={[["preserve", "Keep as is"], ["decimal", "Automatic 1 / 1.1 / 1.1.1"], ["none", "Remove automatic numbering"]]}
            />
          </Field>
          <p className="text-[11.5px] leading-snug text-muted-foreground">
            Numbering style changes only the first level of numbered lists. List structure and item order are never changed. If your headings already have typed numbers (&ldquo;1.1&rdquo;), keep heading numbering on &ldquo;Keep as is&rdquo;.
          </p>
        </AccordionContent>
      </AccordionItem>

      {/* ---------------- Tables ---------------- */}
      <AccordionItem value="tables">
        <AccordionTrigger>
          <span className="flex items-center gap-2"><Table2 className="size-4 text-muted-foreground" /> Tables</span>
        </AccordionTrigger>
        <AccordionContent className="flex flex-col gap-3">
          <div className="rounded-lg border px-3 py-1">
            <SwitchRow label="Format tables" checked={t.table.enabled} onChange={(v) => update((x) => void (x.table.enabled = v))} />
          </div>
          {t.table.enabled && (
            <>
              <div className="grid grid-cols-[1fr_96px] gap-2">
                <Field label="Font family">
                  <FontSelect value={t.table.fontFamily} onChange={(v) => update((x) => void (x.table.fontFamily = v))} extra={docFonts} />
                </Field>
                <Field label="Size">
                  <NumberField value={t.table.fontSize} min={5} max={36} step={0.5} suffix="pt" onChange={(v) => update((x) => void (x.table.fontSize = v), "table.size")} />
                </Field>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <Field label="Header background">
                  <ColorField allowNone value={t.table.headerBackground} onChange={(v) => update((x) => void (x.table.headerBackground = v), "table.bg")} />
                </Field>
                <Field label="Header text">
                  <ColorField value={t.table.headerTextColor} onChange={(v) => update((x) => void (x.table.headerTextColor = v), "table.fg")} />
                </Field>
                <Field label="Borders">
                  <SimpleSelect<TableBorder>
                    value={t.table.border}
                    onChange={(v) => update((x) => void (x.table.border = v))}
                    options={[["preserve", "Keep original"], ["all", "All borders"], ["horizontal", "Horizontal only"], ["outer", "Outside only"], ["none", "No borders"]]}
                  />
                </Field>
                <Field label="Border color">
                  <ColorField value={t.table.borderColor} onChange={(v) => update((x) => void (x.table.borderColor = v), "table.bc")} />
                </Field>
                <Field label="Border width">
                  <NumberField value={t.table.borderWidth} min={0.25} max={6} step={0.25} suffix="pt" onChange={(v) => update((x) => void (x.table.borderWidth = v), "table.bw")} />
                </Field>
                <Field label="Cell padding" hint="0 keeps the original padding">
                  <LengthField cm={t.table.cellPadding} unit={unit} max={2} onChange={(v) => update((x) => void (x.table.cellPadding = v), "table.pad")} />
                </Field>
                <Field label="Table alignment">
                  <SimpleSelect value={t.table.alignment} onChange={(v) => update((x) => void (x.table.alignment = v))} options={[["left", "Left"], ["center", "Center"], ["right", "Right"]]} />
                </Field>
                <Field label="Width">
                  <SimpleSelect value={t.table.width} onChange={(v) => update((x) => void (x.table.width = v))} options={[["preserve", "Keep original"], ["auto", "Fit contents"], ["full", "Full page width"]]} />
                </Field>
              </div>
              <div className="rounded-lg border px-3 py-1">
                <SwitchRow label="Bold header row" checked={t.table.headerBold} onChange={(v) => update((x) => void (x.table.headerBold = v))} />
                <SwitchRow label="Repeat header row on each page" checked={t.table.repeatHeaderRow} onChange={(v) => update((x) => void (x.table.repeatHeaderRow = v))} />
                <SwitchRow label="Compact cell spacing" checked={t.table.compactSpacing} onChange={(v) => update((x) => void (x.table.compactSpacing = v))} />
              </div>
            </>
          )}
        </AccordionContent>
      </AccordionItem>

      {/* ---------------- Options ---------------- */}
      <AccordionItem value="options">
        <AccordionTrigger>
          <span className="flex items-center gap-2"><Settings2 className="size-4 text-muted-foreground" /> Formatting rules</span>
        </AccordionTrigger>
        <AccordionContent className="rounded-lg border px-3 py-1">
          <SwitchRow label="Clear direct formatting" hint="Remove hand-applied fonts & sizes so styles take over" checked={t.options.clearDirectFormatting} onChange={(v) => update((x) => void (x.options.clearDirectFormatting = v))} />
          <SwitchRow label="Keep bold/italic words in body text" checked={t.options.keepEmphasis} onChange={(v) => update((x) => void (x.options.keepEmphasis = v))} />
          <SwitchRow label="Keep centered/right short lines" hint="Signatures, dates, short notes" checked={t.options.preserveCenteredShortParagraphs} onChange={(v) => update((x) => void (x.options.preserveCenteredShortParagraphs = v))} />
          <SwitchRow
            label="Center images"
            checked={t.options.figureAlignment === "center"}
            onChange={(v) => update((x) => void (x.options.figureAlignment = v ? "center" : "preserve"))}
          />
          <SwitchRow label="Update table of contents on open" hint="Word asks to refresh fields" checked={t.options.updateFieldsOnOpen} onChange={(v) => update((x) => void (x.options.updateFieldsOnOpen = v))} />
        </AccordionContent>
      </AccordionItem>
    </Accordion>
  );
}

