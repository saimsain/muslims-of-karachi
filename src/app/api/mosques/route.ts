import { getDb } from "@/db";
import { mosqueList } from "@/server/list-cache";

export const dynamic = "force-dynamic";
/** Every published mosque in one file, so search and "near me" also work on a weak or lost connection. */
export async function GET(request: Request) {
  const { body, etag } = await mosqueList(await getDb());
  const headers = { ETag: etag, "Cache-Control": "public, max-age=0, must-revalidate" };
  if (request.headers.get("if-none-match") === etag) return new Response(null, { status: 304, headers });
  return new Response(body, { headers: { ...headers, "Content-Type": "application/json" } });
}
