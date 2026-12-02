import type { BlockRole, DocumentModel, ParagraphBlock, RoleAssignments } from "../types";
import { headingLevelOf, roleForLevel, ROLE_LABELS } from "../types";

export type IssueType =
  | "hierarchy-skip"
  | "first-heading-level"
  | "multiple-titles"
  | "font-mismatch"
  | "size-mismatch"
  | "mixed-fonts"
  | "alignment-mismatch"
  | "manual-list"
  | "low-confidence"
  | "empty-run"
  | "long-heading";

export interface Issue {
  id: string;
  type: IssueType;
  severity: "info" | "warning" | "error";
  paragraphIndex: number;
  message: string;
  suggestion?: string;
  /** Auto-fix: change role of this paragraph */
  fix?: { role: BlockRole };
}

const mode = <T,>(vals: T[]): T | undefined => {
  const m = new Map<T, number>();
  for (const v of vals) m.set(v, (m.get(v) ?? 0) + 1);
  let best: T | undefined,
    bw = -1;
  for (const [k, c] of m) if (c > bw) (best = k), (bw = c);
  return best;
};

function preview(p: ParagraphBlock) {
  const t = p.text.trim();
  return t.length > 48 ? t.slice(0, 48) + "…" : t;
}

export function inspectDocument(model: DocumentModel, roles: RoleAssignments): Issue[] {
  const issues: Issue[] = [];
  const paras = model.paragraphs;
  let n = 0;
  const add = (i: Omit<Issue, "id">) => issues.push({ ...i, id: `${i.type}-${i.paragraphIndex}-${n++}` });

  /* ---- Heading hierarchy ---- */
  let prev = 0;
  let firstSeen = false;
  for (const p of paras) {
    const role = roles[p.index];
    const lvl = headingLevelOf(role);
    if (!lvl) continue;
    if (!firstSeen) {
      firstSeen = true;
      if (lvl > 1) {
        add({
          type: "first-heading-level",
          severity: "warning",
          paragraphIndex: p.index,
          message: `First heading "${preview(p)}" is ${ROLE_LABELS[role]}, not Heading 1.`,
          suggestion: "Change it to Heading 1 so the outline starts at the top level.",
          fix: { role: "heading1" },
        });
        prev = 1;
        continue;
      }
    } else if (lvl > prev + 1) {
      add({
        type: "hierarchy-skip",
        severity: "warning",
        paragraphIndex: p.index,
        message: `"${preview(p)}" jumps from Heading ${prev} to Heading ${lvl}.`,
        suggestion: `Change to ${ROLE_LABELS[roleForLevel(prev + 1)]}.`,
        fix: { role: roleForLevel(prev + 1) },
      });
      prev = prev + 1;
      continue;
    }
    if (p.text.trim().length > 140) {
      add({
        type: "long-heading",
        severity: "info",
        paragraphIndex: p.index,
        message: `Heading "${preview(p)}" is unusually long (${p.text.trim().length} characters).`,
        suggestion: "Check whether this is really a heading.",
        fix: { role: "normal" },
      });
    }
    prev = lvl;
  }

  const titles = paras.filter((p) => roles[p.index] === "title");
  if (titles.length > 1) {
    for (const t of titles.slice(1)) {
      add({
        type: "multiple-titles",
        severity: "info",
        paragraphIndex: t.index,
        message: `More than one Title: "${preview(t)}".`,
        suggestion: "Use Subtitle or Heading 1 for secondary titles.",
        fix: { role: "heading1" },
      });
    }
  }

  /* ---- Formatting consistency within each role group ---- */
  const groups = new Map<BlockRole, ParagraphBlock[]>();
  for (const p of paras) {
    const r = roles[p.index];
    if (["empty", "figure", "toc"].includes(r) || !p.features.length) continue;
    const g = groups.get(r) ?? [];
    g.push(p);
    groups.set(r, g);
  }
  for (const [role, g] of groups) {
    if (g.length < 3) continue;
    const fontMode = mode(g.map((p) => p.features.fontFamily));
    const sizeMode = mode(g.map((p) => p.features.fontSize));
    const alignMode = role === "normal" ? mode(g.filter((p) => p.features.length > 80).map((p) => p.features.alignment)) : undefined;
    for (const p of g) {
      if (fontMode && p.features.fontFamily !== fontMode) {
        add({
          type: "font-mismatch",
          severity: "warning",
          paragraphIndex: p.index,
          message: `${ROLE_LABELS[role]} "${preview(p)}" uses ${p.features.fontFamily}; most ${ROLE_LABELS[role]} paragraphs use ${fontMode}.`,
          suggestion: "Fixed automatically when the template is applied.",
        });
      }
      if (sizeMode !== undefined && Math.abs(p.features.fontSize - sizeMode) >= 0.5) {
        add({
          type: "size-mismatch",
          severity: "warning",
          paragraphIndex: p.index,
          message: `${ROLE_LABELS[role]} "${preview(p)}" is ${p.features.fontSize}pt; the group norm is ${sizeMode}pt.`,
          suggestion: "Fixed automatically when the template is applied.",
        });
      }
      if (p.features.fontFamilies.length > 1) {
        add({
          type: "mixed-fonts",
          severity: "info",
          paragraphIndex: p.index,
          message: `"${preview(p)}" mixes fonts: ${p.features.fontFamilies.join(", ")}.`,
          suggestion: "Direct font overrides are removed when formatting.",
        });
      }
      if (alignMode && p.features.length > 80 && p.features.alignment !== alignMode) {
        add({
          type: "alignment-mismatch",
          severity: "info",
          paragraphIndex: p.index,
          message: `Body paragraph "${preview(p)}" is ${p.features.alignment}-aligned; most are ${alignMode}.`,
          suggestion: "Template alignment will be applied.",
        });
      }
    }
  }

  /* ---- Typed bullets, low-confidence detections ---- */
  for (const p of paras) {
    if (p.features.startsWithManualBullet && !p.features.hasNumbering) {
      add({
        type: "manual-list",
        severity: "info",
        paragraphIndex: p.index,
        message: `"${preview(p)}" uses a typed bullet instead of a Word list.`,
        suggestion: "Convert to a real Word list in Word (Home → Bullets) for consistent indentation.",
      });
    }
    const role = roles[p.index];
    if (headingLevelOf(role) && p.detected.role === role && p.detected.confidence < 0.66) {
      add({
        type: "low-confidence",
        severity: "info",
        paragraphIndex: p.index,
        message: `Low-confidence detection: "${preview(p)}" as ${ROLE_LABELS[role]} (${Math.round(p.detected.confidence * 100)}%).`,
        suggestion: "Review it in the structure panel.",
      });
    }
  }

  return issues;
}

/** Changes the auto-fix would make (for a confirmation dialog). */
export function autoFixPlan(issues: Issue[]): Array<{ paragraphIndex: number; role: BlockRole; reason: string }> {
  const plan = new Map<number, { paragraphIndex: number; role: BlockRole; reason: string }>();
  for (const i of issues) {
    if (!i.fix) continue;
    if (i.type === "long-heading" || i.type === "multiple-titles") continue; // judgement calls: not auto
    plan.set(i.paragraphIndex, { paragraphIndex: i.paragraphIndex, role: i.fix.role, reason: i.message });
  }
  return [...plan.values()];
}

/**
 * Iteratively repair heading hierarchy: re-run until no skips remain
 * (fixing one skip can expose the next).
 */
export function fixHierarchy(model: DocumentModel, roles: RoleAssignments): RoleAssignments {
  const out = { ...roles };
  let prev = 0;
  let first = true;
  for (const p of model.paragraphs) {
    const lvl = headingLevelOf(out[p.index]);
    if (!lvl) continue;
    let next = lvl;
    if (first) {
      next = 1;
      first = false;
    } else if (lvl > prev + 1) next = prev + 1;
    out[p.index] = roleForLevel(next);
    prev = next;
  }
  return out;
}
