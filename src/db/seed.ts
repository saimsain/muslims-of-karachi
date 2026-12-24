import { readFile } from "node:fs/promises";
import type { Db } from "./connect";
import { mosques } from "./schema";

type SeedMosque = {
  slug: string; osm: string; nameEn: string | null; nameUr: string | null; lat: number; lng: number;
  area: string | null; town: string | null; street: string | null; wheelchair: boolean | null;
};

/** Adds listings that are not there yet. Never overwrites one, so it is safe to run again. */
export async function seedMosques(db: Db): Promise<number> {
  const file = JSON.parse(await readFile("data/seed/mosques.json", "utf8")) as { mosques: SeedMosque[] };
  const there = await db.select({ osmId: mosques.osmId, slug: mosques.slug }).from(mosques);
  const known = new Set(there.map((m) => m.osmId)), taken = new Set(there.map((m) => m.slug));
  // An address already in use, by a mosque someone added here, gets a number instead of losing the listing.
  const free = (slug: string) => { let s = slug; for (let n = 2; taken.has(s); n++) s = `${slug}-${n}`; taken.add(s); return s; };
  const rows = file.mosques.filter((m) => !known.has(m.osm)).map((m) => ({
    slug: free(m.slug), osmId: m.osm, nameEn: m.nameEn, nameUr: m.nameUr, latitude: m.lat, longitude: m.lng,
    area: m.area, town: m.town, address: m.street, wheelchair: m.wheelchair,
  }));
  let added = 0;
  for (let i = 0; i < rows.length; i += 500) {
    const inserted = await db.insert(mosques).values(rows.slice(i, i + 500)).onConflictDoNothing({ target: mosques.osmId }).returning({ id: mosques.id });
    added += inserted.length;
  }
  return added;
}
