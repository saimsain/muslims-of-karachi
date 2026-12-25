import { readFile } from "node:fs/promises";
import { eq, sql } from "drizzle-orm";
import { placeOf } from "@/lib/places";
import type { Db } from "./connect";
import { googlePlaces, mosques } from "./schema";

type SeedMosque = {
  slug: string; osm?: string; google?: string; nameEn: string | null; nameUr: string | null; lat: number; lng: number;
  area: string | null; town: string | null; street?: string | null; wheelchair?: boolean | null;
};
/** OpenStreetMap first, so its listings keep the plain addresses. */
const FILES = ["mosques", "google"];

/** Adds listings that are not there yet. Never overwrites one, so it is safe to run again. */
export async function seedMosques(db: Db): Promise<number> {
  const read = async (name: string) => (JSON.parse(await readFile(`data/seed/${name}.json`, "utf8")) as { mosques: SeedMosque[] }).mosques;
  const listed = (await Promise.all(FILES.map(read))).flat();
  const there = await db.select({ osmId: mosques.osmId, googleId: mosques.googleId, slug: mosques.slug }).from(mosques);
  const known = new Set(there.flatMap((m) => [m.osmId, m.googleId])), taken = new Set(there.map((m) => m.slug));
  // An address already in use, by a mosque someone added here, gets a number instead of losing the listing.
  const free = (slug: string) => { let s = slug; for (let n = 2; taken.has(s); n++) s = `${slug}-${n}`; taken.add(s); return s; };
  const rows = listed.filter((m) => !known.has((m.osm ?? m.google)!)).map((m) => ({
    slug: free(m.slug), osmId: m.osm, googleId: m.google, unchecked: !!m.google, nameEn: m.nameEn, nameUr: m.nameUr, latitude: m.lat, longitude: m.lng,
    area: placeOf(m.lat, m.lng).area ?? m.area, town: m.town, address: m.street, wheelchair: m.wheelchair,
  }));
  let added = 0;
  for (let i = 0; i < rows.length; i += 500) {
    const inserted = await db.insert(mosques).values(rows.slice(i, i + 500)).onConflictDoNothing().returning({ id: mosques.id });
    added += inserted.length;
  }
  return added;
}

/** Brings the neighbourhood of each mosque in step with src/lib/places.ts. It only ever comes from the pin, so nobody's edit is lost. */
export async function refreshAreas(db: Db): Promise<number> {
  const rows = await db.select({ id: mosques.id, lat: mosques.latitude, lng: mosques.longitude, area: mosques.area }).from(mosques);
  const changed = rows.map((m) => ({ ...m, to: placeOf(m.lat, m.lng).area })).filter((m) => m.to && m.to !== m.area);
  for (let i = 0; i < changed.length; i += 500) {
    const list = sql.join(changed.slice(i, i + 500).map((m) => sql`(${m.id}::uuid, ${m.lat}::float8, ${m.lng}::float8, ${m.to}::text)`), sql`, `);
    // The pin is compared as well: it may have been moved since it was read.
    await db.execute(sql`update ${mosques} set area = v.area from (values ${list}) as v(id, lat, lng, area) where ${eq(mosques.id, sql`v.id`)} and ${mosques.latitude} = v.lat and ${mosques.longitude} = v.lng`);
  }
  return changed.length;
}

/** The places already weighed by hand in December 2026, so the monthly check starts from there. Only fills an empty table. */
export async function seedGooglePlaces(db: Db): Promise<number> {
  if ((await db.select({ id: googlePlaces.googleId }).from(googlePlaces).limit(1)).length) return 0;
  const { places } = JSON.parse(await readFile("data/seed/google-seen.json", "utf8")) as { places: [string, number, number][] };
  // All or nothing: half a list would send thousands of old places to the moderators.
  await db.transaction(async (tx) => {
    for (let i = 0; i < places.length; i += 2000) await tx.insert(googlePlaces).values(places.slice(i, i + 2000).map(([googleId, latitude, longitude]) => ({ googleId, latitude, longitude })));
  });
  return places.length;
}
