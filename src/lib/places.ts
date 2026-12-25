import data from "./places-data.json";
import known from "./localities.json";

const areas = data.areas as [string, number, number][];
const towns = data.towns as { name: string; ways: number[][] }[];

/** An even-odd test, so the pieces of an outline do not need joining up. */
const inside = (ways: number[][], lat: number, lng: number) => {
  let odd = false;
  for (const w of ways) for (let i = 2; i < w.length; i += 2) {
    const [y1, x1, y2, x2] = [w[i - 2]!, w[i - 1]!, w[i]!, w[i + 1]!];
    if (y1 > lat !== y2 > lat && lng < ((x2 - x1) * (lat - y1)) / (y2 - y1) + x1) odd = !odd;
  }
  return odd;
};
const PAD = 0.003; // About 300 m, so that a box also serves for "beside this road".
const boxed = (list: { name: string; ways: number[][] }[]) => list.map((z) => {
  const y = z.ways.flatMap((w) => w.filter((_, i) => i % 2 === 0)), x = z.ways.flatMap((w) => w.filter((_, i) => i % 2 === 1));
  return { ...z, s: Math.min(...y) - PAD, n: Math.max(...y) + PAD, w: Math.min(...x) - PAD, e: Math.max(...x) + PAD };
});
/** Smallest first. */
const zones = boxed(known.zones);
/** Each piece of road has its own box: one around a road across the whole city would catch everything. */
const roads = boxed(known.roads.flatMap((r) => r.ways.map((w) => ({ name: r.name, ways: [w] }))));
const at = <Z extends { s: number; n: number; w: number; e: number }>(list: Z[], lat: number, lng: number) => list.filter((z) => lat > z.s && lat < z.n && lng > z.w && lng < z.e);
/** Large places that hold many neighbourhoods. A neighbourhood inside one is the better answer. */
const WIDE = new Set(["PECHS", "Nazimabad", "FB Area", "Clifton", "Gulistan-e-Johar", "DHA", "Korangi Industrial Area", "Bahria Town", "Buffer Zone", "SMCHS"]);

const metres = (lat: number, lng: number, b: number, a: number) => Math.hypot((a - lng) * Math.cos((lat * Math.PI) / 180), b - lat) * 111_195;
/** The areas in strips about a kilometre high, so that only those nearby are measured. */
const strips = new Map<number, typeof areas>();
const strip = (lat: number) => Math.floor(lat * 100);
for (const a of areas) { const s = strips.get(strip(a[1])); if (s) s.push(a); else strips.set(strip(a[1]), [a]); }
const nearest = (lat: number, lng: number, within: number, ok: (b: number, a: number) => boolean = () => true) => {
  let area: string | null = null, best = within;
  const near = within / 111_195;
  for (let s = strip(lat - near); s <= strip(lat + near); s++) for (const [name, a, b] of strips.get(s) ?? []) {
    if (Math.abs(a - lat) > near) continue;
    const d = metres(lat, lng, a, b);
    if (d < best && ok(a, b)) [area, best] = [name, d];
  }
  return area;
};
/** The neighbourhood and town a pin falls in. `town` is null outside Karachi. */
export function placeOf(lat: number, lng: number): { area: string | null; town: string | null } {
  const within = at(zones, lat, lng).filter((z) => inside(z.ways, lat, lng)), wide = within.find((z) => WIDE.has(z.name)), exact = within.find((z) => !WIDE.has(z.name));
  const area = exact?.name ?? (wide ? nearest(lat, lng, 800, (a, b) => inside(wide.ways, a, b)) ?? wide.name : nearest(lat, lng, 2500));
  return { area, town: towns.find(({ ways }) => inside(ways, lat, lng))?.name ?? null };
}

/** What people call one mosque or one corner of the city, when no outline has that name. */
const LANDMARKS: [string, number, number, number][] = [
  // Masjid-e-Tooba, in the part of DHA that the map's outline leaves out.
  ["Gol Masjid", 24.84328, 67.05413, 60], ["DHA Phase 2", 24.84328, 67.05413, 60],
  ["Water Pump", 24.9369, 67.0759, 600], ["Nagan Chowrangi", 24.9651, 67.067, 700], ["Boat Basin", 24.823, 67.023, 700]];
const besideRoad = (ways: number[][], lat: number, lng: number) => ways.some((w) => {
  const k = Math.cos((lat * Math.PI) / 180);
  for (let i = 2; i < w.length; i += 2) {
    const [ay, ax, by, bx] = [w[i - 2]! - lat, (w[i - 1]! - lng) * k, w[i]! - lat, (w[i + 1]! - lng) * k];
    const len = (bx - ax) ** 2 + (by - ay) ** 2, along = len ? Math.max(0, Math.min(1, -(ax * (bx - ax) + ay * (by - ay)) / len)) : 0;
    if (Math.hypot(ax + along * (bx - ax), ay + along * (by - ay)) * 111_195 < 300) return true;
  }
  return false;
});
/** Every other name somebody might search this spot by: the wider place, the roads beside it, a local nickname. */
export function alsoKnownAs(lat: number, lng: number, area: string | null): string[] {
  const names = [
    ...at(zones, lat, lng).filter((z) => inside(z.ways, lat, lng)).map((z) => z.name),
    ...at(roads, lat, lng).filter((r) => besideRoad(r.ways, lat, lng)).map((r) => r.name),
    nearest(lat, lng, 600),
    ...LANDMARKS.filter(([, a, b, m]) => metres(lat, lng, a, b) < m).map(([n]) => n),
  ];
  return [...new Set(names)].filter((n): n is string => !!n && !area?.startsWith(n));
}
