// Writes src/lib/places-data.json: neighbourhood points and simplified town outlines, used to
// work out the area and town of a pin someone drops. Same rules as build-seed.mjs.
import { readFile, writeFile } from "node:fs/promises";
const read = async (n) => JSON.parse(await readFile(`data/raw/${n}.json`, "utf8")).elements;
const [places, boundaries] = await Promise.all([read("places"), read("boundaries")]);
const r4 = (x) => +x.toFixed(4);
const areas = places
  .map((n) => [n.tags["name:en"] ?? n.tags.name, r4(n.lat), r4(n.lon)])
  .filter(([n]) => n && /[a-z]/i.test(n) && !/^(UC|Sector|Block|C1|F|D) ?-?/.test(n))
  .map(([n, a, b]) => [n.replace(/\bCooperative Housing Society\b/i, "Society").replace(/\s+e\s+/g, "-e-").replace(/\s+/g, " ").trim(), a, b]);
const towns = boundaries
  .filter((r) => r.type === "relation" && r.tags.admin_level === "7" && /Town$/.test(r.tags["name:en"] ?? r.tags.name ?? ""))
  .map((r) => ({
    name: (r.tags["name:en"] ?? r.tags.name).replace(/ Town$/, ""),
    // Kept as separate way segments; an even-odd test does not need them joined up.
    ways: r.members.filter((m) => m.type === "way" && m.geometry).map((m) => m.geometry.flatMap((p) => [+p.lat.toFixed(5), +p.lon.toFixed(5)])),
  }));
await writeFile("src/lib/places-data.json", JSON.stringify({ areas, towns }));
console.log({ areas: areas.length, towns: towns.length });
