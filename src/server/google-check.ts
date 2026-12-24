import { and, desc, eq, gt, sql } from "drizzle-orm";
import type { Db } from "@/db/connect";
import { googleChecks, googlePlaces, mosques, suggestions } from "@/db/schema";
import { alike, GOOGLE_FIELDS, type GooglePlace, mosqueFrom } from "@/lib/google-names";
import { metresBetween } from "@/lib/listing";
import { placeOf } from "@/lib/places";
import { GOOGLE, insertPending } from "./mosques";

// Once a month a scraper on Apify looks through Google Maps, one part of Karachi at a time, and tells this site when a
// part is ready. See docs/DATA.md. No key is needed: the message is only a run's number, and everything else is read
// from Apify itself, which says whose run it is.
const APIFY = "https://api.apify.com/v2", OWNER = "TK9uDvc8JgnNAsA8z", SCRAPER = "rpGhsx64IbXMWXhHj";
export const AREAS = 8;
/** More than this from one part means something is off, or a flood no moderator could read. The rest wait a month. */
const MOST_NEW = 100;
/** This many places on one spot means Google does not know where they are. */
const SHARED_PIN = 6;
const MOVED_M = 100;

export type Run = { id: string; area: string; places: GooglePlace[] };
/** Reads a finished run, or null when it is not one of ours. */
export async function fetchRun(runId: string, get: typeof fetch = fetch): Promise<Run | null> {
  if (!/^[A-Za-z0-9]{17}$/.test(runId)) return null;
  const read = async (path: string) => {
    const res = await get(`${APIFY}/${path}`, { cache: "no-store", signal: AbortSignal.timeout(25_000) });
    if (res.status === 404) return null;
    if (!res.ok) throw new Error(`Apify answered ${res.status}`);
    return res.json() as Promise<unknown>;
  };
  const run = ((await read(`actor-runs/${runId}`)) as { data?: Record<string, string | undefined> } | null)?.data;
  if (!run || run.userId !== OWNER || run.actId !== SCRAPER || !run.actorTaskId || run.status !== "SUCCEEDED") return null;
  const items = await read(`datasets/${run.defaultDatasetId}/items?clean=true&fields=${GOOGLE_FIELDS}`);
  if (!Array.isArray(items)) throw new Error("Apify sent no list");
  return { id: runId, area: run.actorTaskId, places: (items as GooglePlace[]).filter((p) => p && typeof p.placeId === "string" && typeof p.latitude === "number" && typeof p.longitude === "number") };
}
export const alreadyChecked = async (db: Db, runId: string) =>
  (await db.select({ id: googleChecks.runId }).from(googleChecks).where(eq(googleChecks.runId, runId))).length > 0;

/**
 * Hands a moderator what is new since last time, and pins Google has moved. Changes nothing on the public site.
 * "Closed" on Google is ignored: the scraper gets it wrong too often to act on.
 */
export async function takeIn(db: Db, run: Run) {
  return db.transaction(async (tx) => {
    // Parts can finish together, and neighbours overlap: one at a time.
    await tx.execute(sql`select pg_advisory_xact_lock(7140201)`);
    if (await alreadyChecked(tx, run.id)) return null;
    const seen = new Map((await tx.select().from(googlePlaces)).map((p) => [p.googleId, p]));
    if (!seen.size) throw new Error("The list of places already looked at is missing: run `npm run db:seed`");
    const all = await tx.select({ id: mosques.id, googleId: mosques.googleId, nameEn: mosques.nameEn, nameUr: mosques.nameUr, lat: mosques.latitude, lng: mosques.longitude, status: mosques.status, isVerified: mosques.isVerified }).from(mosques);
    const listed = new Map(all.filter((m) => m.googleId).map((m) => [m.googleId!, m]));
    const places = [...new Map(run.places.map((p) => [p.placeId, { ...p, lat: p.latitude!, lng: p.longitude! }])).values()];
    const spot = (p: { lat: number; lng: number }) => `${p.lat.toFixed(5)},${p.lng.toFixed(5)}`, spots = new Map<string, number>();
    for (const p of places) spots.set(spot(p), (spots.get(spot(p)) ?? 0) + 1);

    let added = 0, moved = 0;
    const looked: (typeof googlePlaces.$inferInsert)[] = [];
    for (const p of places) {
      const before = seen.get(p.placeId), now = { googleId: p.placeId, latitude: p.lat, longitude: p.lng };
      if (before) {
        if (metresBetween({ lat: before.latitude, lng: before.longitude }, p) <= MOVED_M) continue;
      }
      const m = listed.get(p.placeId), where = placeOf(p.lat, p.lng), goodPin = spots.get(spot(p))! < SHARED_PIN && !!where.town;
      if (m) {
        looked.push(now);
        // Whatever Google said before is out of date.
        await tx.update(suggestions).set({ status: "closed", decidedAt: new Date() }).where(and(eq(suggestions.mosqueId, m.id), eq(suggestions.senderHash, GOOGLE), eq(suggestions.status, "pending")));
        // A caretaker knows better than Google where their mosque is.
        if (!goodPin || m.isVerified) continue;
        // Nobody has looked at this one yet, so the moderator simply gets the newer pin.
        if (m.status === "pending") await tx.update(mosques).set({ latitude: p.lat, longitude: p.lng, ...where }).where(eq(mosques.id, m.id));
        const d = Math.round(metresBetween(m, p));
        if (m.status !== "published" || d <= MOVED_M) continue;
        await tx.insert(suggestions).values({ mosqueId: m.id, kind: "edit", changes: { latitude: p.lat, longitude: p.lng }, note: `Google Maps now shows it ${d} m away from here.`, moderatorOnly: true, senderHash: GOOGLE });
        moved++;
        continue;
      }
      const found = goodPin ? mosqueFrom(p) : null;
      // Anything within 60 m may be the same mosque under another name, so it is not offered either.
      const twin = found && all.some((o) => { const d = metresBetween(o, p); return d < 60 || (d < 250 && alike(o, found) === 1); });
      if (found && !twin) {
        if (added >= MOST_NEW) continue; // Not marked as looked at, so it comes back next month.
        const m = await insertPending(tx, { ...found, googleId: p.placeId }, null);
        all.push({ id: m.id, googleId: p.placeId, nameEn: m.nameEn, nameUr: m.nameUr, lat: p.lat, lng: p.lng, status: "pending", isVerified: false });
        added++;
      }
      looked.push(now);
    }
    for (let i = 0; i < looked.length; i += 1000) {
      await tx.insert(googlePlaces).values(looked.slice(i, i + 1000)).onConflictDoUpdate({ target: googlePlaces.googleId, set: { latitude: sql`excluded.latitude`, longitude: sql`excluded.longitude` } });
    }
    await tx.insert(googleChecks).values({ runId: run.id, area: run.area, places: places.length, added, moved });
    return { places: places.length, added, moved };
  });
}

/** The latest monthly check, for the moderators' page. */
export async function lastCheck(db: Db) {
  const [last] = await db.select().from(googleChecks).orderBy(desc(googleChecks.createdAt)).limit(1);
  if (!last) return null;
  const since = new Date(last.createdAt.getTime() - 3 * 86_400_000);
  const [sum] = await db.select({ areas: sql<number>`count(distinct ${googleChecks.area})::int`, places: sql<number>`sum(${googleChecks.places})::int`, added: sql<number>`sum(${googleChecks.added})::int`, moved: sql<number>`sum(${googleChecks.moved})::int` }).from(googleChecks).where(gt(googleChecks.createdAt, since));
  return { at: last.createdAt, ...sum! };
}
