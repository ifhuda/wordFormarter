import { DocxError, IntegrityError, precheckFile, validateTemplate, getPreset, DEFAULT_PRESET_ID, type FormattingTemplate, type RoleAssignments, ASSIGNABLE_ROLES, type BlockRole } from "@/lib/engine";

export const API_MAX_BYTES = Number(process.env.API_MAX_UPLOAD_MB ?? process.env.NEXT_PUBLIC_MAX_UPLOAD_MB ?? 25) * 1024 * 1024;

export function jsonError(status: number, error: string, extra?: Record<string, unknown>) {
  return Response.json({ error, ...extra }, { status, headers: { "Cache-Control": "no-store" } });
}

/** Optional shared-secret protection for the HTTP API (set API_KEY to enable). */
export function checkApiKey(req: Request): Response | null {
  const key = process.env.API_KEY;
  if (!key) return null;
  const got = req.headers.get("x-api-key") ?? req.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  return got === key ? null : jsonError(401, "Invalid or missing API key");
}

export async function readUpload(req: Request): Promise<{ name: string; bytes: Uint8Array; form: FormData } | Response> {
  const len = Number(req.headers.get("content-length") ?? 0);
  if (len && len > API_MAX_BYTES + 64 * 1024) return jsonError(413, `Upload exceeds ${Math.round(API_MAX_BYTES / 1024 / 1024)} MB`);
  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return jsonError(400, "Expected multipart/form-data with a 'file' field");
  }
  const file = form.get("file");
  if (!(file instanceof File)) return jsonError(400, "Missing 'file' field");
  const head = new Uint8Array(await file.slice(0, 4).arrayBuffer());
  const check = precheckFile(file.name, file.size, file.type, head);
  if (!check.ok) return jsonError(415, check.error!);
  if (file.size > API_MAX_BYTES) return jsonError(413, "File too large");
  return { name: file.name, bytes: new Uint8Array(await file.arrayBuffer()), form };
}

export function templateFrom(form: FormData): FormattingTemplate | Response {
  const raw = form.get("template");
  const presetId = String(form.get("preset") ?? "");
  if (typeof raw === "string" && raw.trim()) {
    try {
      const { template, errors } = validateTemplate(JSON.parse(raw));
      if (!template) return jsonError(422, "Invalid template", { details: errors });
      return template;
    } catch {
      return jsonError(400, "'template' must be JSON");
    }
  }
  const p = getPreset(presetId || DEFAULT_PRESET_ID);
  if (!p) return jsonError(404, `Unknown preset '${presetId}'`);
  return p;
}

export function overridesFrom(form: FormData): RoleAssignments | Response {
  const raw = form.get("overrides");
  if (typeof raw !== "string" || !raw.trim()) return {};
  try {
    const obj = JSON.parse(raw) as Record<string, string>;
    const out: RoleAssignments = {};
    for (const [k, v] of Object.entries(obj)) {
      if (!/^\d+$/.test(k) || !ASSIGNABLE_ROLES.includes(v as BlockRole)) return jsonError(422, `Invalid override ${k}: ${v}`);
      out[Number(k)] = v as BlockRole;
    }
    return out;
  } catch {
    return jsonError(400, "'overrides' must be JSON like {\"12\":\"heading2\"}");
  }
}

export function engineError(e: unknown): Response {
  if (e instanceof DocxError) return jsonError(422, e.message, { code: e.code });
  if (e instanceof IntegrityError) return jsonError(500, e.message, { checks: e.checks });
  // Never echo document content in errors/logs
  console.error("[swf] processing failed:", (e as Error)?.name, (e as Error)?.message?.slice(0, 200));
  return jsonError(500, "Processing failed");
}
