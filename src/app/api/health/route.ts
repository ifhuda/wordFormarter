import { connection } from "next/server";

export async function GET() {
  await connection();
  return Response.json({ status: "ok", service: "smart-word-formatter", time: new Date().toISOString() });
}
