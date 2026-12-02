import { applyFormatting, parseDocx, resolveRoles } from "@/lib/engine";
import { checkApiKey, engineError, overridesFrom, readUpload, templateFrom } from "@/lib/server/api";

export const runtime = "nodejs";
export const maxDuration = 60;

/**
 * POST /api/format  (multipart/form-data)
 *   file       .docx (required)
 *   preset     preset id (optional, default professional-standard)
 *   template   template JSON (optional, overrides preset)
 *   overrides  JSON {paragraphIndex: role} (optional)
 * Returns the formatted .docx. Report is in the X-SWF-Report header (JSON).
 */
export async function POST(req: Request) {
  const denied = checkApiKey(req);
  if (denied) return denied;
  const up = await readUpload(req);
  if (up instanceof Response) return up;
  const template = templateFrom(up.form);
  if (template instanceof Response) return template;
  const overrides = overridesFrom(up.form);
  if (overrides instanceof Response) return overrides;
  try {
    const model = await parseDocx(up.bytes, up.name);
    const { bytes, report } = await applyFormatting(up.bytes, resolveRoles(model, overrides), template);
    const summary = {
      paragraphsRestyled: report.paragraphsRestyled,
      headingsByLevel: report.headingsByLevel,
      directPropsRemoved: report.directPropsRemoved,
      tablesFormatted: report.tablesFormatted,
      sectionsUpdated: report.sectionsUpdated,
      integrityOk: report.integrity.ok,
      warnings: report.warnings,
      durationMs: report.durationMs,
    };
    const outName = up.name.replace(/\.docx$/i, "") + "_formatted.docx";
    return new Response(bytes as BodyInit, {
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        "Content-Disposition": `attachment; filename="${encodeURIComponent(outName)}"; filename*=UTF-8''${encodeURIComponent(outName)}`,
        "X-SWF-Report": encodeURIComponent(JSON.stringify(summary)),
        "Cache-Control": "no-store",
      },
    });
  } catch (e) {
    return engineError(e);
  }
}
