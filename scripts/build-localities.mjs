// Writes src/lib/localities.json: the neighbourhoods people name in a search (PECHS, DHA Phase 2, FB Area Block 14),
// with their outlines, and the roads they go by. From OpenStreetMap, saved by hand as data/raw/localities.json and,
// for the roads, data/raw/roads.json (every highway with these names in `name` or `name:en`: many carry only Urdu in `name`).
import { readFile, writeFile } from "node:fs/promises";
const { elements } = JSON.parse(await readFile("data/raw/localities.json", "utf8"));
const { elements: streets } = JSON.parse(await readFile("data/raw/roads.json", "utf8"));
const r4 = (x) => +x.toFixed(4);
const FULL = { "Pakistan Employee Co-operative Housing Society": "PECHS", "Sindhi Muslim Co-Operative Housing Society": "SMCHS", "Karachi Administrative Employee Housing Society": "KAECHS", Defence: "DHA" };
const tidy = (s) => (FULL[s] ?? s).replace(/\s+/g, " ").trim().replace(/ e /g, "-e-").replace(/Jauhar/g, "Johar").replace(/Extention/, "Extension").replace(/Co-? ?Operative/i, "Cooperative").replace(/Cooperative Housing Society/, "Society").replace(/Sctor/, "Sector").replace(/bLOCK/, "Block").replace(/(5) A 3$/, "$1A3").replace(/^Bahria Town (Sports City )?Karachi$/, "Bahria Town").replace(/^Nazimabad (\d)$/, "Nazimabad No. $1");
// Blocks and sectors are only useful with the name of the place they belong to.
const NAMED = /^(FB Area|North Nazimabad|Gulshan-e-|Gulistan-e-|DHA|PECHS|SMCHS|KAECHS|Clifton|Nazimabad|New Karachi Sector|KDA Scheme|Muhammad Ali Society|Dehli Mercantile|Jinnah Cooperative|Jinnah Society|Bahria Town)/;
/** Douglas-Peucker, to about 20 metres. */
const thin = (pts, eps = 0.0002) => {
  if (pts.length < 3) return pts;
  const [a, b] = [pts[0], pts.at(-1)], dx = b[1] - a[1], dy = b[0] - a[0], len = Math.hypot(dx, dy);
  let at = 0, far = 0;
  pts.forEach((p, i) => { const d = len ? Math.abs(dy * (p[1] - a[1]) - dx * (p[0] - a[0])) / len : Math.hypot(p[0] - a[0], p[1] - a[1]); if (d > far) [at, far] = [i, d]; });
  return far > eps ? [...thin(pts.slice(0, at + 1), eps).slice(0, -1), ...thin(pts.slice(at), eps)] : [a, b];
};
const line = (g) => thin(g.map((p) => [p.lat, p.lon])).flatMap(([a, b]) => [r4(a), r4(b)]);
const zones = new Map();
for (const e of elements) {
  const name = tidy(e.tags["name:en"] ?? e.tags.name ?? ""), level = Number(e.tags.admin_level);
  if (e.tags.highway || !/^[\x20-\x7e]+$/.test(name) || /^(Block|Sector|Sindh|North Western)/.test(name)) continue;
  if (level < 10 || !(level >= 10 || NAMED.test(name))) { if (!(level === 8 && /^Clifton/.test(name))) continue; }
  const ways = e.type === "way" ? [line(e.geometry)] : e.members.filter((m) => m.type === "way" && m.geometry && m.role !== "inner").map((m) => line(m.geometry));
  // An administrative outline beats a hand-drawn one of the same name.
  if (!zones.has(name) || level) zones.set(name, ways);
}
const size = (ways) => { const y = ways.flatMap((w) => w.filter((_, i) => !(i % 2))), x = ways.flatMap((w) => w.filter((_, i) => i % 2)); return (Math.max(...y) - Math.min(...y)) * (Math.max(...x) - Math.min(...x)); };
// The number is how far each one reaches from end to end, in degrees, so that a half-loaded road is noticed.
const ROADS = [["Shahrah-e-Faisal", /^Sha?h?rah[ -]e[ -]Faisal(?!.*(Exit|Service))/i, 0.13], ["I.I. Chundrigar Road", /^I\.?I\.? Chundrigar/, 0.02], ["Tariq Road", /^Tariq Road$/, 0.01], ["Burns Road", /^Burns Road$/, 0.005],
  ["M.A. Jinnah Road", /^(New )?(M\.? ?A\.?|Muhammad Ali) ?Jinnah Road$/, 0.06], ["Rashid Minhas Road", /^Rashid Minhas Road$/, 0.07], ["University Road", /^University Road$/, 0.12], ["Shahrah-e-Pakistan", /^Shahrah[ -]e[ -]Pakistan$/i, 0.04]];
const roads = ROADS.map(([name, re, reach]) => {
  // West of 67.05 there is another, smaller Rashid Minhas Road.
  const ways = streets.filter((e) => /^(trunk|primary|secondary)$/.test(e.tags.highway) && re.test(e.tags["name:en"] ?? e.tags.name ?? "") && !(name === "Rashid Minhas Road" && e.geometry[0].lon < 67.05)).map((e) => line(e.geometry));
  const y = ways.flatMap((w) => w.filter((_, i) => !(i % 2))), x = ways.flatMap((w) => w.filter((_, i) => i % 2)), far = Math.max(Math.max(...y) - Math.min(...y), Math.max(...x) - Math.min(...x));
  if (!(far >= reach)) throw new Error(`${name} is only partly there: ${far}`);
  return { name, ways };
});
// Smallest first, so the first outline a pin falls in is the most exact.
const out = { zones: [...zones].map(([name, ways]) => ({ name, ways })).sort((a, b) => size(a.ways) - size(b.ways)), roads };
await writeFile("src/lib/localities.json", JSON.stringify(out));
console.log(out.zones.length, out.zones.map((z) => z.name).join(", "), roads.map((r) => `${r.name}:${r.ways.length}`).join(" "));
