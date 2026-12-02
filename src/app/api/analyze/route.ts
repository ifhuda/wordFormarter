import { inspectDocument, parseDocx, resolveRoles } from "@/lib/engine";
import { checkApiKey, engineError, readUpload } from "@/lib/server/api";

export const runtime = "nodejs";
export const maxDuration = 60;

/** POST /api/analyze — returns detected structure, stats and issues as JSON. */
export async function POST(req: Request) {
  const denied = checkApiKey(req);
  if (denied) return denied;
  const up = await readUpload(req);
  if (up instanceof Response) return up;
  try {
    const model = await parseDocx(up.bytes, up.name);
    const roles = resolveRoles(model, {});
    return Response.json(
      {
        fileName: model.fileName,
        stats: model.stats,
        sections: model.sections,
        bodyFont: { family: model.bodyFontFamily, size: model.bodyFontSize },
        warnings: model.warnings,
        structure: model.paragraphs
          .filter((p) => p.detected.role !== "empty")
          .map((p) => ({ index: p.index, role: p.detected.role, confidence: p.detected.confidence, source: p.detected.source, text: p.text.slice(0, 160) })),
        issues: inspectDocument(model, roles),
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (e) {
    return engineError(e);
  }
}
