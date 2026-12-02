/** Formatting template model. Lengths are stored in centimetres, spacing in points. */

export type Alignment = "left" | "center" | "right" | "justify";

export type LineSpacing =
  | { mode: "multiple"; value: number } // 1.0, 1.15, 1.5, 2.0, custom
  | { mode: "exact"; value: number } // points
  | { mode: "atLeast"; value: number }; // points

export const ELEMENT_KEYS = [
  "title",
  "subtitle",
  "heading1",
  "heading2",
  "heading3",
  "heading4",
  "heading5",
  "heading6",
  "normal",
  "caption",
  "list",
] as const;
export type ElementKey = (typeof ELEMENT_KEYS)[number];

export const HEADING_KEYS = ["heading1", "heading2", "heading3", "heading4", "heading5", "heading6"] as const;
export type HeadingKey = (typeof HEADING_KEYS)[number];

export interface TextStyle {
  fontFamily: string;
  fontSize: number; // pt
  bold: boolean;
  italic: boolean;
  underline: boolean;
  strike: boolean;
  allCaps: boolean;
  color: string; // hex RRGGBB without '#'
  characterSpacing: number; // pt (0 = normal)
  alignment: Alignment;
  lineSpacing: LineSpacing;
  spacingBefore: number; // pt
  spacingAfter: number; // pt
  indentLeft: number; // cm
  indentRight: number; // cm
  firstLine: number; // cm (positive)
  hanging: number; // cm (positive; mutually exclusive with firstLine)
  keepWithNext: boolean;
  keepLinesTogether: boolean;
  pageBreakBefore: boolean;
}

export type PaperSize = "A4" | "A3" | "A5" | "Letter" | "Legal" | "Custom";
export type Orientation = "portrait" | "landscape";

export interface PageSetup {
  paperSize: PaperSize;
  width: number; // cm, used when Custom
  height: number; // cm, used when Custom
  orientation: Orientation;
  /** Keep each section's own orientation when the document mixes portrait/landscape. */
  keepMixedOrientation: boolean;
  margins: { top: number; bottom: number; left: number; right: number; gutter: number };
  headerDistance: number; // cm
  footerDistance: number; // cm
}

export type PageNumberFormat = "n" | "page-n" | "page-n-of-N" | "n-of-N" | "dash-n-dash";

export interface HeaderFooterSettings {
  /** preserve = leave existing headers/footers untouched; replace = generate from settings. */
  mode: "preserve" | "replace";
  headerText: string;
  headerAlignment: "left" | "center" | "right";
  footerText: string;
  footerAlignment: "left" | "center" | "right";
  pageNumber: {
    enabled: boolean;
    position: "header" | "footer";
    alignment: "left" | "center" | "right";
    format: PageNumberFormat;
  };
  differentFirstPage: boolean;
  differentOddEven: boolean;
  fontSize: number; // pt
}

export type NumberFormat = "preserve" | "decimal" | "lowerLetter" | "upperLetter" | "lowerRoman" | "upperRoman";

export interface ListSettings {
  enabled: boolean;
  bulletChar: "preserve" | "•" | "◦" | "▪" | "–" | "➢" | "✓";
  numberFormat: NumberFormat;
  /** Re-indent list levels; 0 = preserve the document's own indentation. */
  indentPerLevel: number; // cm
  hanging: number; // cm
  /** Automatic multilevel numbering for Heading 1-6. */
  headingNumbering: "preserve" | "none" | "decimal";
}

export type TableBorder = "preserve" | "all" | "horizontal" | "outer" | "none";

export interface TableSettings {
  enabled: boolean;
  fontFamily: string;
  fontSize: number;
  headerBackground: string; // hex, "" = none
  headerTextColor: string; // hex
  headerBold: boolean;
  border: TableBorder;
  borderColor: string;
  borderWidth: number; // pt
  cellPadding: number; // cm, 0 = preserve
  alignment: "left" | "center" | "right";
  width: "preserve" | "auto" | "full";
  repeatHeaderRow: boolean;
  compactSpacing: boolean;
}

export interface FormattingOptions {
  /** Remove run-level font/size overrides so styles govern the document. */
  clearDirectFormatting: boolean;
  /** Keep bold/italic/underline that authors applied to words inside body text. */
  keepEmphasis: boolean;
  /** Keep center/right alignment on short body paragraphs (signatures, notes). */
  preserveCenteredShortParagraphs: boolean;
  figureAlignment: "preserve" | "center";
  /** Ask Word to refresh fields (TOC) when the document is opened. */
  updateFieldsOnOpen: boolean;
}

export interface FormattingTemplate {
  id: string;
  name: string;
  description: string;
  builtIn: boolean;
  version: 1;
  createdAt: string;
  updatedAt: string;
  page: PageSetup;
  styles: Record<ElementKey, TextStyle>;
  headerFooter: HeaderFooterSettings;
  list: ListSettings;
  table: TableSettings;
  options: FormattingOptions;
}

export const ELEMENT_LABELS: Record<ElementKey, string> = {
  title: "Document Title",
  subtitle: "Subtitle",
  heading1: "Heading 1",
  heading2: "Heading 2",
  heading3: "Heading 3",
  heading4: "Heading 4",
  heading5: "Heading 5",
  heading6: "Heading 6",
  normal: "Normal Text",
  caption: "Caption",
  list: "List Paragraph",
};
