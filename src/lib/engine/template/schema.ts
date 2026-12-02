import type { FormattingTemplate } from "./types";
import { cloneTemplate, DEFAULT_PRESET_ID, getPreset } from "./presets";

export const TEMPLATE_SCHEMA_VERSION = 1;

type Json = Record<string, unknown>;

const isObj = (v: unknown): v is Json => typeof v === "object" && v !== null && !Array.isArray(v);

/**
 * Overlay `input` onto `base`, keeping only keys that exist in base and whose
 * primitive type matches. Unknown keys are dropped; wrong types are reported.
 */
function overlay(base: unknown, input: unknown, path: string, errors: string[]): unknown {
  if (isObj(base)) {
    if (!isObj(input)) {
      if (input !== undefined) errors.push(`${path || "template"} should be an object`);
      return base;
    }
    const out: Json = {};
    for (const k of Object.keys(base)) out[k] = overlay(base[k], input[k], path ? `${path}.${k}` : k, errors);
    // LineSpacing is a union keyed by "mode"; accept it whole if valid
    if ("mode" in base && "value" in base && isObj(input) && ["multiple", "exact", "atLeast"].includes(String(input.mode))) {
      out.mode = input.mode;
    }
    return out;
  }
  if (input === undefined) return base;
  if (typeof base !== typeof input) {
    errors.push(`${path} should be ${typeof base}`);
    return base;
  }
  if (typeof input === "number" && !Number.isFinite(input)) {
    errors.push(`${path} is not a finite number`);
    return base;
  }
  return input;
}

function clampRanges(t: FormattingTemplate, errors: string[]) {
  const check = (v: number, min: number, max: number, path: string) => {
    if (v < min || v > max) errors.push(`${path} must be between ${min} and ${max}`);
  };
  for (const [k, s] of Object.entries(t.styles)) {
    check(s.fontSize, 4, 96, `styles.${k}.fontSize`);
    check(s.spacingBefore, 0, 200, `styles.${k}.spacingBefore`);
    check(s.spacingAfter, 0, 200, `styles.${k}.spacingAfter`);
    check(s.lineSpacing.value, 0.5, s.lineSpacing.mode === "multiple" ? 5 : 200, `styles.${k}.lineSpacing`);
    if (!/^#?[0-9a-fA-F]{6}$/.test(s.color)) errors.push(`styles.${k}.color must be a hex colour`);
    if (!s.fontFamily.trim()) errors.push(`styles.${k}.fontFamily is empty`);
  }
  const m = t.page.margins;
  for (const [k, v] of Object.entries(m)) check(v, 0, 10, `page.margins.${k}`);
  check(t.page.width, 5, 120, "page.width");
  check(t.page.height, 5, 120, "page.height");
  if (!["A4", "A3", "A5", "Letter", "Legal", "Custom"].includes(t.page.paperSize)) errors.push("page.paperSize is invalid");
  if (!["portrait", "landscape"].includes(t.page.orientation)) errors.push("page.orientation is invalid");
}

export function validateTemplate(input: unknown): { template: FormattingTemplate | null; errors: string[] } {
  const errors: string[] = [];
  if (!isObj(input)) return { template: null, errors: ["File does not contain a JSON object."] };
  const raw = isObj(input.template) ? input.template : input; // accept export envelope
  const base = cloneTemplate(getPreset(DEFAULT_PRESET_ID)!);
  const merged = overlay(base, raw, "", errors) as FormattingTemplate;
  merged.builtIn = false;
  merged.version = 1;
  if (!merged.name?.trim()) errors.push("name is required");
  clampRanges(merged, errors);
  return { template: errors.length ? null : merged, errors };
}
