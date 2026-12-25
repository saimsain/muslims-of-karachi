import { createHash } from "node:crypto";
import type { Db } from "@/db/connect";
import { toListing } from "@/lib/listing";
import { alsoKnownAs } from "@/lib/places";
import { listMosques, season } from "./mosques";

const KEEP_MS = 30_000;
type Entry = { at: number; value: Promise<{ body: string; etag: string }> };
// On `globalThis` because pages and route handlers are bundled apart and would otherwise each hold a copy.
const store = globalThis as typeof globalThis & { mosqueList?: Entry };

/** Worked out once per pin: thousands of outlines are looked through. */
const names = new Map<string, string[]>();
const alsoAt = (lat: number, lng: number, area: string | null) => {
  const key = `${lat},${lng},${area}`;
  let known = names.get(key);
  if (!known) names.set(key, known = alsoKnownAs(lat, lng, area));
  return known.length ? known : undefined;
};
/** The public list as text, shared by all visitors for up to 30 seconds. */
export function mosqueList(db: Db) {
  const kept = store.mosqueList;
  if (kept && Date.now() - kept.at < KEEP_MS) return kept.value;
  const value = Promise.all([listMosques(db), season(db)]).then(([rows, s]) => {
    const list = rows.map((m) => ({ ...toListing(m, s.since), also: alsoAt(m.latitude, m.longitude, m.area) })), body = JSON.stringify(list);
    return { body, etag: `W/"${createHash("sha1").update(body).digest("base64url")}"` };
  });
  const entry: Entry = { at: Date.now(), value };
  store.mosqueList = entry;
  value.catch(() => { if (store.mosqueList === entry) store.mosqueList = undefined; });
  return value;
}
/** Called after every change, so an edit shows at once on this server and within 30 seconds on others. */
export const clearMosqueList = () => { store.mosqueList = undefined; };
