import { getDb } from "@/db";
import { limit } from "@/server/accounts";
import { AppError } from "@/server/errors";
import { getSender } from "@/server/session";
import { alreadyChecked, fetchRun, takeIn } from "@/server/google-check";

export const dynamic = "force-dynamic";
export const maxDuration = 60;
/** Apify calls this when a part of the monthly check is ready, and calls again later if it does not get a 200. */
export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as { resource?: { id?: unknown } } | null;
  const id = body?.resource?.id;
  if (typeof id !== "string" || !/^[A-Za-z0-9]{17}$/.test(id)) return new Response(null, { status: 400 });
  try {
    const db = await getDb();
    if (await alreadyChecked(db, id)) return Response.json({ done: "before" });
    // Counted per caller, so nobody else can use up the calls Apify needs.
    await limit(db, `google-check:${await getSender()}`, 300, 3_600_000);
    const run = await fetchRun(id);
    if (!run) return new Response(null, { status: 404 });
    return Response.json((await takeIn(db, run)) ?? { done: "before" });
  } catch (err) {
    if (err instanceof AppError) return new Response(null, { status: 429 });
    console.error("Google check failed:", err);
    return new Response(null, { status: 500 });
  }
}
