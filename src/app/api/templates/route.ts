import { PRESETS } from "@/lib/engine/template/presets";

/** GET /api/templates — built-in presets (custom templates live in the browser). */
export async function GET() {
  return Response.json({ presets: PRESETS });
}
