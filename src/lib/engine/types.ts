import type { Alignment, Orientation, PaperSize } from "./template/types";

export type HeadingLevel = 1 | 2 | 3 | 4 | 5 | 6;

export type BlockRole =
  | "title"
  | "subtitle"
  | "heading1"
  | "heading2"
  | "heading3"
  | "heading4"
  | "heading5"
  | "heading6"
  | "normal"
  | "list"
  | "caption"
  | "toc"
  | "figure"
  | "empty";

export const ROLE_LABELS: Record<BlockRole, string> = {
  title: "Title",
  subtitle: "Subtitle",
  heading1: "Heading 1",
  heading2: "Heading 2",
  heading3: "Heading 3",
  heading4: "Heading 4",
  heading5: "Heading 5",
  heading6: "Heading 6",
  normal: "Normal Text",
  list: "List Item",
  caption: "Caption",
  toc: "Table of Contents",
  figure: "Figure / Image",
  empty: "Empty Paragraph",
};

export const ASSIGNABLE_ROLES: BlockRole[] = [
  "title",
  "subtitle",
  "heading1",
  "heading2",
  "heading3",
  "heading4",
  "heading5",
  "heading6",
  "normal",
  "list",
  "caption",
];

export function headingLevelOf(role: BlockRole): HeadingLevel | null {
  const m = /^heading([1-6])$/.exec(role);
  return m ? (Number(m[1]) as HeadingLevel) : null;
}

export function roleForLevel(level: number): BlockRole {
  const l = Math.min(6, Math.max(1, Math.round(level)));
  return `heading${l}` as BlockRole;
}

export type DetectionSource = "style" | "outline" | "pattern" | "visual" | "position" | "content" | "default";

export interface TextPattern {
  kind:
    | "bab"
    | "dotted"
    | "upperRoman"
    | "upperAlpha"
    | "lowerAlpha"
    | "lowerRoman"
    | "paren"
    | "chapterWord";
  /** for dotted numbers: number of components (1.2.3 => 3) */
  depth: number;
  label: string;
  /** true when the pattern alone is strong evidence of a heading */
  strong: boolean;
}

export interface ParagraphFeatures {
  length: number;
  wordCount: number;
  fontSize: number; // effective dominant size (pt)
  fontFamily: string; // effective dominant font
  fontFamilies: string[]; // distinct fonts in runs
  fontSizes: number[]; // distinct sizes in runs
  boldRatio: number;
  italicRatio: number;
  underlineRatio: number;
  capsRatio: number; // uppercase letters / letters (incl. caps formatting)
  alignment: Alignment;
  spacingBefore: number; // pt
  spacingAfter: number; // pt
  indentLeft: number; // cm
  firstLine: number; // cm
  hasNumbering: boolean;
  numberingLevel: number;
  numberingFormat: string | null; // bullet, decimal, ...
  outlineLevel: number | null; // 0-based, effective
  styleHeadingLevel: number | null; // from style name/outline
  styleKind: "title" | "subtitle" | "caption" | "toc" | "list" | "heading" | "normal" | "other";
  hasDrawing: boolean;
  hasPageBreak: boolean;
  endsSection: boolean;
  endsWithPunctuation: boolean;
  startsWithManualBullet: boolean;
  pattern: TextPattern | null;
  inTocField: boolean;
  directFormattingRuns: number; // runs carrying font/size overrides
}

export interface Detection {
  role: BlockRole;
  confidence: number; // 0..1
  source: DetectionSource;
  reasons: string[];
  /** Group key used by "apply to all similar". */
  signature: string;
}

export interface ParagraphBlock {
  id: string; // "p:<index>"
  index: number; // position among body paragraphs (walk order)
  order: number; // position among all blocks (paragraphs + tables)
  text: string;
  styleId: string | null;
  styleName: string | null;
  features: ParagraphFeatures;
  detected: Detection;
  sectionIndex: number;
}

export interface TableBlock {
  id: string; // "t:<index>"
  index: number;
  order: number;
  rows: number;
  cols: number;
  preview: string;
  nested: boolean;
  hasHeaderRow: boolean;
  sectionIndex: number;
}

export interface SectionInfo {
  index: number;
  paperSize: PaperSize;
  widthCm: number;
  heightCm: number;
  orientation: Orientation;
  margins: { top: number; bottom: number; left: number; right: number; gutter: number };
  headerDistance: number;
  footerDistance: number;
  hasHeader: boolean;
  hasFooter: boolean;
  titlePage: boolean;
  breakType: string;
}

export interface DocumentStats {
  paragraphs: number;
  nonEmptyParagraphs: number;
  words: number;
  characters: number;
  tables: number;
  images: number;
  hyperlinks: number;
  footnotes: number;
  endnotes: number;
  sections: number;
  pageBreaks: number;
  lists: number;
  comments: number;
  trackedChanges: number;
  embeddedObjects: number;
  /** From docProps/app.xml as last saved by Word — may be stale or missing. */
  pagesFromMetadata: number | null;
  /** Rough estimate from word count when metadata is missing. */
  pagesEstimated: number;
}

export interface DocumentModel {
  fileName: string;
  fileSize: number;
  paragraphs: ParagraphBlock[];
  tables: TableBlock[];
  sections: SectionInfo[];
  stats: DocumentStats;
  bodyFontSize: number;
  bodyFontFamily: string;
  themeFonts: { major: string | null; minor: string | null };
  stylesUsed: string[];
  hasToc: boolean;
  evenAndOddHeaders: boolean;
  warnings: string[];
  parseMs: number;
}

/** Final role per paragraph index after user overrides. */
export type RoleAssignments = Record<number, BlockRole>;

export function resolveRoles(model: DocumentModel, overrides: RoleAssignments): RoleAssignments {
  const out: RoleAssignments = {};
  for (const p of model.paragraphs) out[p.index] = overrides[p.index] ?? p.detected.role;
  return out;
}
