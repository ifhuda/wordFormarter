import type { BlockRole, Detection, DetectionSource, ParagraphBlock, TextPattern } from "../types";
import { roleForLevel } from "../types";
import { CAPTION_RE } from "./patterns";

interface Candidate {
  p: ParagraphBlock;
  key: string;
  confidence: number;
  source: DetectionSource;
  reasons: string[];
  fixedLevel?: number;
  strong: boolean;
}

export function estimateBodySize(paras: ParagraphBlock[]): number {
  const w = new Map<number, number>();
  for (const p of paras) {
    const f = p.features;
    if (f.length < 60 || f.styleHeadingLevel !== null || f.inTocField) continue;
    w.set(f.fontSize, (w.get(f.fontSize) ?? 0) + f.length);
  }
  if (w.size === 0) {
    for (const p of paras) {
      if (!p.features.length) continue;
      w.set(p.features.fontSize, (w.get(p.features.fontSize) ?? 0) + p.features.length);
    }
  }
  let best = 11,
    bw = -1;
  for (const [k, v] of w) if (v > bw) (best = k), (bw = v);
  return best;
}

function patternKey(pt: TextPattern): string {
  if (pt.kind === "dotted") return `dotted${pt.depth}`;
  return pt.kind;
}

function describePattern(pt: TextPattern): string {
  switch (pt.kind) {
    case "bab":
      return `Chapter marker "${pt.label}"`;
    case "chapterWord":
      return `Section marker "${pt.label}"`;
    case "dotted":
      return pt.depth === 1 ? `Numbered section "${pt.label}."` : `Numbered sub-section "${pt.label}" (depth ${pt.depth})`;
    case "upperRoman":
      return `Roman numeral "${pt.label}."`;
    case "upperAlpha":
      return `Letter marker "${pt.label}."`;
    case "lowerAlpha":
      return `Lower-case letter "${pt.label}"`;
    case "lowerRoman":
      return `Lower-case roman "${pt.label}"`;
    case "paren":
      return `Parenthesised number "${pt.label})"`;
  }
}

function set(p: ParagraphBlock, role: BlockRole, confidence: number, source: DetectionSource, reasons: string[], signature?: string) {
  const d: Detection = {
    role,
    confidence: Math.round(Math.min(0.99, Math.max(0.05, confidence)) * 100) / 100,
    source,
    reasons,
    signature: signature ?? `${source}:${role}:${p.styleId ?? "Normal"}`,
  };
  p.detected = d;
}

/**
 * Classify every body paragraph. Combines three evidence types:
 * 1. Word styles / outline levels (most reliable),
 * 2. typed numbering patterns (BAB I, 1.1, A., I.),
 * 3. visual cues (size relative to body text, bold, caps, isolation).
 * Heading levels for non-styled paragraphs are inferred from the order in
 * which numbering schemes appear (outline stack), not from font size alone.
 */
export function detectStructure(paras: ParagraphBlock[]): void {
  const bodySize = estimateBodySize(paras);
  const nonEmpty = paras.filter((p) => p.features.length > 0);
  const nextNonEmpty = new Map<number, ParagraphBlock | undefined>();
  const prevNonEmpty = new Map<number, ParagraphBlock | undefined>();
  nonEmpty.forEach((p, i) => {
    nextNonEmpty.set(p.index, nonEmpty[i + 1]);
    prevNonEmpty.set(p.index, nonEmpty[i - 1]);
  });

  const candidates: Candidate[] = [];
  const hasStyleTitle = paras.some((p) => p.features.styleKind === "title");

  for (const p of paras) {
    const f = p.features;
    const sizeBoost = f.fontSize - bodySize;
    const reasons: string[] = [];

    if (f.inTocField || f.styleKind === "toc") {
      set(p, "toc", 0.95, "content", ["Inside a Table of Contents field"]);
      continue;
    }
    if (f.length === 0) {
      if (f.hasDrawing) set(p, "figure", 0.95, "content", ["Paragraph holds an image/shape"], "content:figure");
      else set(p, "empty", 0.99, "content", ["Empty paragraph"], "content:empty");
      continue;
    }
    if (f.hasDrawing && f.length <= 3) {
      set(p, "figure", 0.9, "content", ["Paragraph holds an image/shape"], "content:figure");
      continue;
    }
    if (f.styleKind === "title") {
      set(p, "title", 0.97, "style", [`Word style "${p.styleName}"`], `style:${p.styleId}`);
      continue;
    }
    if (f.styleKind === "subtitle") {
      set(p, "subtitle", 0.97, "style", [`Word style "${p.styleName}"`], `style:${p.styleId}`);
      continue;
    }
    if (f.styleHeadingLevel !== null) {
      const lvl = Math.min(6, f.styleHeadingLevel);
      const r = [`Word style "${p.styleName}"`];
      if (f.styleHeadingLevel > 6) r.push(`Level ${f.styleHeadingLevel} mapped to Heading 6`);
      candidates.push({ p, key: f.pattern ? patternKey(f.pattern) : `style${lvl}`, confidence: 0.97, source: "style", reasons: r, fixedLevel: lvl, strong: true });
      continue;
    }
    if (f.outlineLevel !== null && f.outlineLevel < 6) {
      candidates.push({
        p,
        key: f.pattern ? patternKey(f.pattern) : `outline${f.outlineLevel}`,
        confidence: 0.9,
        source: "outline",
        reasons: [`Paragraph outline level ${f.outlineLevel + 1}`],
        fixedLevel: f.outlineLevel + 1,
        strong: true,
      });
      continue;
    }
    if (f.styleKind === "caption") {
      set(p, "caption", 0.95, "style", [`Word style "${p.styleName}"`], `style:${p.styleId}`);
      continue;
    }
    if (CAPTION_RE.test(p.text.trim()) && f.length <= 250) {
      set(p, "caption", 0.85, "content", ["Starts with a caption label (Tabel/Gambar/Figure)"], "content:caption");
      continue;
    }

    const endsSentence = /[.;,!?]["')\]]?$/.test(p.text.trim());
    const endsColon = /:$/.test(p.text.trim());
    const headingLike =
      f.length <= 160 && f.wordCount <= 22 && !endsSentence && (!endsColon || f.boldRatio > 0.8) && !f.hasDrawing;
    const bold = f.boldRatio >= 0.8;
    const caps = f.capsRatio >= 0.85 && f.length >= 3;
    const bigger = sizeBoost >= 1;
    const emphasis = bold || caps || bigger || f.underlineRatio >= 0.8;
    if (bold) reasons.push("Bold");
    if (caps) reasons.push("All caps");
    if (bigger) reasons.push(`Font ${f.fontSize}pt vs body ${bodySize}pt`);
    if (headingLike) reasons.push("Short line without sentence ending");

    // Word-numbered lists (numPr) stay lists unless they look strongly like headings
    if (f.hasNumbering) {
      const next = nextNonEmpty.get(p.index);
      const headingish =
        headingLike && bold && f.length <= 100 && f.numberingFormat !== "bullet" && next && !next.features.hasNumbering && next.features.length > 80;
      if (!headingish) {
        set(p, "list", 0.9, "style", [`Word list (${f.numberingFormat ?? "numbered"}, level ${f.numberingLevel + 1})`], `list:${f.numberingFormat}:${f.numberingLevel}`);
        continue;
      }
      candidates.push({ p, key: `autonum${f.numberingLevel}`, confidence: 0.62, source: "visual", reasons: ["Bold auto-numbered line followed by body text", ...reasons], strong: false });
      continue;
    }
    if (f.startsWithManualBullet) {
      set(p, "list", 0.8, "content", ["Starts with a typed bullet character"], "content:manual-bullet");
      continue;
    }

    const pt = f.pattern;
    if (pt && headingLike) {
      const desc = describePattern(pt);
      if (pt.kind === "bab" || pt.kind === "chapterWord") {
        candidates.push({ p, key: pt.kind, confidence: 0.93, source: "pattern", reasons: [desc, ...reasons], strong: true });
        continue;
      }
      if (pt.kind === "dotted" && pt.depth >= 2) {
        if (pt.strong || emphasis) {
          candidates.push({ p, key: patternKey(pt), confidence: 0.78 + (emphasis ? 0.12 : 0), source: "pattern", reasons: [desc, ...reasons], strong: pt.strong });
          continue;
        }
      } else if (pt.kind === "dotted" && pt.depth === 1) {
        if (emphasis && f.length <= 120) {
          candidates.push({ p, key: patternKey(pt), confidence: 0.72 + (caps ? 0.1 : 0) + (bigger ? 0.05 : 0), source: "pattern", reasons: [desc, ...reasons], strong: false });
          continue;
        }
      } else if (emphasis && f.length <= 110) {
        candidates.push({ p, key: patternKey(pt), confidence: 0.64 + (bigger ? 0.08 : 0), source: "pattern", reasons: [desc, ...reasons], strong: false });
        continue;
      }
    }

    // Purely visual headings
    if (headingLike && f.length <= 120 && !endsColon) {
      const next = nextNonEmpty.get(p.index);
      const nextIsBody = !!next && (next.features.length > 60 || next.features.boldRatio < 0.5);
      const vkey = `visual:${Math.round(f.fontSize * 2) / 2}:${bold ? "b" : ""}${caps ? "c" : ""}`;
      if (sizeBoost >= 1.5 && (bold || sizeBoost >= 3 || caps)) {
        candidates.push({ p, key: vkey, confidence: 0.6 + Math.min(0.25, sizeBoost * 0.04) + (bold ? 0.05 : 0), source: "visual", reasons, strong: false });
        continue;
      }
      if (bold && f.boldRatio >= 0.95 && f.wordCount <= 12 && nextIsBody) {
        candidates.push({ p, key: vkey, confidence: 0.6 + (caps ? 0.08 : 0), source: "visual", reasons: [...reasons, "Followed by body text"], strong: false });
        continue;
      }
      if (caps && f.wordCount <= 8 && (f.alignment === "center" || bold) && nextIsBody) {
        candidates.push({ p, key: vkey, confidence: 0.58, source: "visual", reasons: [...reasons, "Followed by body text"], strong: false });
        continue;
      }
    }

    const conf = f.length > 80 ? 0.92 : 0.75;
    set(p, "normal", conf, "default", f.length > 80 ? ["Body text"] : ["No heading signals"], "role:normal");
  }

  /* ---- Suppress runs of weak, same-scheme items (they are lists, not headings) ---- */
  const byIndex = new Map(candidates.map((c) => [c.p.index, c]));
  const suppressed = new Set<number>();
  for (const c of candidates) {
    if (c.strong || c.fixedLevel !== undefined || c.source === "visual") continue;
    const prev = prevNonEmpty.get(c.p.index);
    const next = nextNonEmpty.get(c.p.index);
    const prevC = prev ? byIndex.get(prev.index) : undefined;
    const nextC = next ? byIndex.get(next.index) : undefined;
    const sameScheme = (o?: Candidate) => o && o.key === c.key && !o.strong && o.fixedLevel === undefined;
    if (sameScheme(prevC) || sameScheme(nextC)) suppressed.add(c.p.index);
  }

  /* ---- Title / subtitle from position (only when no Title style exists) ---- */
  const firstHeadingIdx = candidates.find((c) => !suppressed.has(c.p.index))?.p.index ?? Infinity;
  if (!hasStyleTitle) {
    const early = nonEmpty.slice(0, 3).filter((p) => p.index <= firstHeadingIdx);
    const t = early.find((p) => {
      const f = p.features;
      const boost = f.fontSize - bodySize;
      const isCand = byIndex.get(p.index);
      if (isCand && (isCand.fixedLevel !== undefined || isCand.strong)) return false;
      if (f.pattern) return false;
      return f.length <= 150 && !/[.;,!?]$/.test(p.text.trim()) && (f.alignment === "center" || boost >= 6) && (f.boldRatio > 0.5 || boost >= 2);
    });
    if (t) {
      byIndex.delete(t.index);
      const i = candidates.findIndex((c) => c.p.index === t.index);
      if (i >= 0) candidates.splice(i, 1);
      set(t, "title", 0.75, "position", ["First prominent line of the document", t.features.alignment === "center" ? "Centered" : "Large font"], "position:title");
      const s = nextNonEmpty.get(t.index);
      if (
        s &&
        s.features.alignment === "center" &&
        s.features.length <= 200 &&
        !s.features.pattern &&
        s.features.fontSize <= t.features.fontSize &&
        !(byIndex.get(s.index)?.fixedLevel !== undefined)
      ) {
        byIndex.delete(s.index);
        const j = candidates.findIndex((c) => c.p.index === s.index);
        if (j >= 0) candidates.splice(j, 1);
        set(s, "subtitle", 0.62, "position", ["Centered line directly below the title"], "position:subtitle");
      }
    }
  }

  /* ---- Assign levels with an outline stack ---- */
  let stack: string[] = [];
  let prevCand: Candidate | null = null;
  let prevLevel = 0;
  for (const c of candidates) {
    if (suppressed.has(c.p.index)) {
      set(c.p, "list", 0.6, "content", ["Consecutive items with the same numbering scheme — treated as a list", ...c.reasons.slice(0, 1)], `pattern-list:${c.key}`);
      continue;
    }
    let level: number;
    const prevNE = prevNonEmpty.get(c.p.index);
    if (c.fixedLevel !== undefined) {
      level = c.fixedLevel;
      stack = stack.slice(0, level - 1);
      while (stack.length < level - 1) stack.push(`__pad${stack.length}`);
      stack[level - 1] = c.key;
    } else if (
      prevCand &&
      prevNE === prevCand.p &&
      (prevCand.key === "bab" || prevCand.key === "chapterWord") &&
      !c.p.features.pattern
    ) {
      // "BAB I" followed by the chapter name on its own line → same level
      level = prevLevel;
      c.reasons.unshift("Chapter name following a chapter marker");
    } else if (c.key.startsWith("dotted")) {
      const d = Number(c.key.slice(6));
      const existing = stack.indexOf(c.key);
      const parentIdx = d > 1 ? stack.lastIndexOf(`dotted${d - 1}`) : -1;
      if (existing >= 0) {
        level = existing + 1;
        stack = stack.slice(0, existing + 1);
      } else if (parentIdx >= 0) {
        stack = stack.slice(0, parentIdx + 1);
        stack.push(c.key);
        level = stack.length;
      } else {
        stack.push(c.key);
        level = stack.length;
      }
    } else {
      const i = stack.indexOf(c.key);
      if (i >= 0) {
        level = i + 1;
        stack = stack.slice(0, i + 1);
      } else {
        stack.push(c.key);
        level = stack.length;
      }
    }
    if (level > 6) {
      c.reasons.push(`Inferred level ${level} capped at Heading 6`);
      level = 6;
    }
    set(c.p, roleForLevel(level), c.confidence, c.source, c.reasons, `${c.source}:${c.key}`);
    prevCand = c;
    prevLevel = level;
  }
}

/** Paragraph indices sharing the same detection signature (for "apply to similar"). */
export function similarParagraphs(paras: ParagraphBlock[], index: number): number[] {
  const target = paras.find((p) => p.index === index);
  if (!target) return [];
  return paras.filter((p) => p.detected.signature === target.detected.signature).map((p) => p.index);
}
