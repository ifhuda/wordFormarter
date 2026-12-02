import type {
  ElementKey,
  FormattingTemplate,
  HeaderFooterSettings,
  ListSettings,
  TableSettings,
  TextStyle,
  FormattingOptions,
  PageSetup,
} from "./types";

const EPOCH = "2026-01-01T00:00:00.000Z";

export function baseText(font: string, size: number, overrides: Partial<TextStyle> = {}): TextStyle {
  return {
    fontFamily: font,
    fontSize: size,
    bold: false,
    italic: false,
    underline: false,
    strike: false,
    allCaps: false,
    color: "000000",
    characterSpacing: 0,
    alignment: "left",
    lineSpacing: { mode: "multiple", value: 1.15 },
    spacingBefore: 0,
    spacingAfter: 0,
    indentLeft: 0,
    indentRight: 0,
    firstLine: 0,
    hanging: 0,
    keepWithNext: false,
    keepLinesTogether: false,
    pageBreakBefore: false,
    ...overrides,
  };
}

function heading(font: string, size: number, o: Partial<TextStyle> = {}): TextStyle {
  return baseText(font, size, {
    bold: true,
    alignment: "left",
    lineSpacing: { mode: "multiple", value: 1.0 },
    spacingBefore: 12,
    spacingAfter: 6,
    keepWithNext: true,
    keepLinesTogether: true,
    ...o,
  });
}

const defaultHeaderFooter = (): HeaderFooterSettings => ({
  mode: "preserve",
  headerText: "",
  headerAlignment: "right",
  footerText: "",
  footerAlignment: "left",
  pageNumber: { enabled: true, position: "footer", alignment: "center", format: "n" },
  differentFirstPage: false,
  differentOddEven: false,
  fontSize: 9,
});

const defaultList = (o: Partial<ListSettings> = {}): ListSettings => ({
  enabled: true,
  bulletChar: "preserve",
  numberFormat: "preserve",
  indentPerLevel: 0,
  hanging: 0.63,
  headingNumbering: "preserve",
  ...o,
});

const defaultTable = (font: string, size: number, o: Partial<TableSettings> = {}): TableSettings => ({
  enabled: true,
  fontFamily: font,
  fontSize: size,
  headerBackground: "D9E2F3",
  headerTextColor: "000000",
  headerBold: true,
  border: "all",
  borderColor: "808080",
  borderWidth: 0.5,
  cellPadding: 0.19,
  alignment: "center",
  width: "full",
  repeatHeaderRow: true,
  compactSpacing: true,
  ...o,
});

const defaultOptions = (): FormattingOptions => ({
  clearDirectFormatting: true,
  keepEmphasis: true,
  preserveCenteredShortParagraphs: true,
  figureAlignment: "center",
  updateFieldsOnOpen: true,
});

const page = (o: Partial<PageSetup> & { margins: PageSetup["margins"] }): PageSetup => ({
  paperSize: "A4",
  width: 21,
  height: 29.7,
  orientation: "portrait",
  keepMixedOrientation: true,
  headerDistance: 1.25,
  footerDistance: 1.25,
  ...o,
});

function makeStyles(
  font: string,
  normal: TextStyle,
  sizes: { title: number; subtitle: number; h: [number, number, number, number, number, number] },
  headingOverrides: Partial<Record<ElementKey, Partial<TextStyle>>> = {},
): Record<ElementKey, TextStyle> {
  const [h1, h2, h3, h4, h5, h6] = sizes.h;
  const s: Record<ElementKey, TextStyle> = {
    title: heading(font, sizes.title, { alignment: "center", spacingBefore: 0, spacingAfter: 12 }),
    subtitle: baseText(font, sizes.subtitle, {
      alignment: "center",
      spacingAfter: 12,
      color: "404040",
      lineSpacing: { mode: "multiple", value: 1.0 },
    }),
    heading1: heading(font, h1, { spacingBefore: 18, spacingAfter: 6 }),
    heading2: heading(font, h2, { spacingBefore: 12, spacingAfter: 6 }),
    heading3: heading(font, h3, { spacingBefore: 12, spacingAfter: 4 }),
    heading4: heading(font, h4, { italic: true, spacingBefore: 8, spacingAfter: 4 }),
    heading5: heading(font, h5, { spacingBefore: 8, spacingAfter: 4 }),
    heading6: heading(font, h6, { bold: false, italic: true, spacingBefore: 6, spacingAfter: 3 }),
    normal,
    caption: baseText(font, Math.max(8, normal.fontSize - 1), {
      italic: true,
      alignment: "center",
      spacingBefore: 3,
      spacingAfter: 9,
      lineSpacing: { mode: "multiple", value: 1.0 },
    }),
    list: { ...normal, firstLine: 0, indentLeft: 0.63, alignment: normal.alignment, spacingAfter: 3 },
  };
  for (const [k, v] of Object.entries(headingOverrides)) Object.assign(s[k as ElementKey], v);
  return s;
}

function preset(
  id: string,
  name: string,
  description: string,
  build: () => Omit<FormattingTemplate, "id" | "name" | "description" | "builtIn" | "version" | "createdAt" | "updatedAt">,
): FormattingTemplate {
  return { id, name, description, builtIn: true, version: 1, createdAt: EPOCH, updatedAt: EPOCH, ...build() };
}

export const PRESETS: FormattingTemplate[] = [
  preset("professional-standard", "Professional Standard", "Default for work documents, reports and documentation.", () => {
    const font = "Arial";
    const normal = baseText(font, 11, {
      alignment: "justify",
      lineSpacing: { mode: "multiple", value: 1.15 },
      spacingAfter: 6,
    });
    return {
      page: page({ margins: { top: 2.54, bottom: 2.54, left: 2.54, right: 2.54, gutter: 0 } }),
      styles: makeStyles(font, normal, { title: 18, subtitle: 12, h: [16, 14, 12, 11, 11, 10] }),
      headerFooter: defaultHeaderFooter(),
      list: defaultList(),
      table: defaultTable(font, 10),
      options: defaultOptions(),
    };
  }),
  preset("academic-formal", "Academic / Formal", "Academic reports, research papers and formal documents.", () => {
    const font = "Times New Roman";
    const normal = baseText(font, 12, {
      alignment: "justify",
      lineSpacing: { mode: "multiple", value: 1.5 },
      firstLine: 1.27,
      spacingAfter: 0,
    });
    return {
      page: page({ margins: { top: 3, bottom: 3, left: 4, right: 3, gutter: 0 } }),
      styles: makeStyles(font, normal, { title: 16, subtitle: 12, h: [14, 13, 12, 12, 12, 11] }, {
        list: { firstLine: 0, spacingAfter: 0 },
        caption: { fontSize: 11 },
      }),
      headerFooter: { ...defaultHeaderFooter(), pageNumber: { enabled: true, position: "footer", alignment: "center", format: "n" } },
      list: defaultList(),
      table: defaultTable(font, 11, { headerBackground: "F2F2F2" }),
      options: defaultOptions(),
    };
  }),
  preset("business-report", "Business Report", "Business and management reports with a modern, airy layout.", () => {
    const font = "Aptos";
    const normal = baseText(font, 11, {
      alignment: "left",
      lineSpacing: { mode: "multiple", value: 1.15 },
      spacingAfter: 8,
    });
    return {
      page: page({ margins: { top: 2.5, bottom: 2.5, left: 2.5, right: 2.5, gutter: 0 } }),
      styles: makeStyles(font, normal, { title: 20, subtitle: 13, h: [16, 14, 12, 11, 11, 11] }, {
        title: { alignment: "left" },
        subtitle: { alignment: "left" },
        caption: { alignment: "left" },
        list: { spacingAfter: 4 },
      }),
      headerFooter: { ...defaultHeaderFooter(), pageNumber: { enabled: true, position: "footer", alignment: "right", format: "page-n-of-N" } },
      list: defaultList(),
      table: defaultTable(font, 10, { headerBackground: "1F3864", headerTextColor: "FFFFFF", border: "horizontal" }),
      options: defaultOptions(),
    };
  }),
  preset("compact-document", "Compact Document", "Technical documentation and long documents — dense and readable.", () => {
    const font = "Arial";
    const normal = baseText(font, 10, {
      alignment: "left",
      lineSpacing: { mode: "multiple", value: 1.0 },
      spacingAfter: 3,
    });
    return {
      page: page({ margins: { top: 2, bottom: 2, left: 2, right: 2, gutter: 0 }, headerDistance: 1, footerDistance: 1 }),
      styles: makeStyles(font, normal, { title: 16, subtitle: 11, h: [14, 12, 11, 10, 10, 10] }, {
        heading1: { spacingBefore: 12, spacingAfter: 4 },
        heading2: { spacingBefore: 8, spacingAfter: 3 },
        heading3: { spacingBefore: 6, spacingAfter: 3 },
        list: { spacingAfter: 2 },
      }),
      headerFooter: defaultHeaderFooter(),
      list: defaultList(),
      table: defaultTable(font, 9, { cellPadding: 0.1 }),
      options: defaultOptions(),
    };
  }),
  preset("custom-blank", "Custom", "Starting point for your own template — every setting is editable.", () => {
    const font = "Calibri";
    const normal = baseText(font, 11, { alignment: "left", spacingAfter: 6 });
    return {
      page: page({ margins: { top: 2.5, bottom: 2.5, left: 2.5, right: 2.5, gutter: 0 } }),
      styles: makeStyles(font, normal, { title: 20, subtitle: 12, h: [16, 14, 12, 11, 11, 10] }),
      headerFooter: defaultHeaderFooter(),
      list: defaultList(),
      table: defaultTable(font, 10),
      options: defaultOptions(),
    };
  }),
];

export const DEFAULT_PRESET_ID = "professional-standard";

export function getPreset(id: string): FormattingTemplate | undefined {
  return PRESETS.find((p) => p.id === id);
}

export function cloneTemplate<T>(t: T): T {
  return JSON.parse(JSON.stringify(t)) as T;
}

/* ------------------------------------------------------------------ */
/* Heading presets — apply a size/weight scale to all headings at once */
/* ------------------------------------------------------------------ */

export interface HeadingPreset {
  id: string;
  name: string;
  description: string;
  /** Sizes are relative to body size when `relative` is true. */
  levels: Array<{ size: number; bold: boolean; italic: boolean; allCaps?: boolean }>;
  relative?: boolean;
  alignmentH1?: "left" | "center";
}

export const HEADING_PRESETS: HeadingPreset[] = [
  {
    id: "classic",
    name: "Classic",
    description: "16 / 14 / 12 / 11 / 11 / 10 pt — bold, the last levels italic.",
    levels: [
      { size: 16, bold: true, italic: false },
      { size: 14, bold: true, italic: false },
      { size: 12, bold: true, italic: false },
      { size: 11, bold: true, italic: true },
      { size: 11, bold: true, italic: false },
      { size: 10, bold: false, italic: true },
    ],
  },
  {
    id: "thesis",
    name: "Thesis (BAB centered)",
    description: "Chapter headings centered & uppercase, sub-headings left aligned.",
    levels: [
      { size: 14, bold: true, italic: false, allCaps: true },
      { size: 12, bold: true, italic: false },
      { size: 12, bold: true, italic: false },
      { size: 12, bold: true, italic: true },
      { size: 12, bold: false, italic: true },
      { size: 12, bold: false, italic: true },
    ],
    alignmentH1: "center",
  },
  {
    id: "modern",
    name: "Modern contrast",
    description: "Large H1, clear step-down — good for reports read on screen.",
    levels: [
      { size: 20, bold: true, italic: false },
      { size: 16, bold: true, italic: false },
      { size: 13, bold: true, italic: false },
      { size: 12, bold: true, italic: false },
      { size: 11, bold: true, italic: true },
      { size: 11, bold: false, italic: true },
    ],
  },
  {
    id: "body-relative",
    name: "Proportional to body",
    description: "Body +4, +3, +2, +1, +0, +0 pt — keeps the hierarchy tight.",
    relative: true,
    levels: [
      { size: 4, bold: true, italic: false },
      { size: 3, bold: true, italic: false },
      { size: 2, bold: true, italic: false },
      { size: 1, bold: true, italic: true },
      { size: 0, bold: true, italic: false },
      { size: 0, bold: false, italic: true },
    ],
  },
];

export function applyHeadingPreset(t: FormattingTemplate, presetId: string): FormattingTemplate {
  const p = HEADING_PRESETS.find((h) => h.id === presetId);
  if (!p) return t;
  const next = cloneTemplate(t);
  const body = next.styles.normal.fontSize;
  p.levels.forEach((lv, i) => {
    const key = `heading${i + 1}` as ElementKey;
    const s = next.styles[key];
    s.fontSize = p.relative ? body + lv.size : lv.size;
    s.bold = lv.bold;
    s.italic = lv.italic;
    s.allCaps = !!lv.allCaps;
    if (i === 0 && p.alignmentH1) s.alignment = p.alignmentH1;
    else if (i === 0) s.alignment = "left";
  });
  return next;
}

/** Copy font family/color from one element to all headings ("Apply to All Headings"). */
export function applyToAllHeadings(
  t: FormattingTemplate,
  source: ElementKey,
  fields: Array<keyof TextStyle>,
): FormattingTemplate {
  const next = cloneTemplate(t);
  const src = next.styles[source];
  for (let i = 1; i <= 6; i++) {
    const key = `heading${i}` as ElementKey;
    if (key === source) continue;
    for (const f of fields) (next.styles[key] as unknown as Record<string, unknown>)[f] = JSON.parse(JSON.stringify(src[f]));
  }
  return next;
}
