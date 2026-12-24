// Downloads the raw OpenStreetMap data used to pre-seed the directory.
// Output goes to data/raw (git-ignored). Run `npm run data:build` afterwards.
import { mkdir, writeFile } from "node:fs/promises";

const BBOX = "24.70,66.75,25.25,67.50"; // south,west,north,east around Karachi Division
const HOSTS = [
  "https://overpass-api.de/api/interpreter",
  "https://overpass.kumi.systems/api/interpreter",
];
const QUERIES = {
  mosques: `[out:json][timeout:180];(nwr["amenity"="place_of_worship"]["religion"="muslim"](${BBOX});nwr["building"="mosque"](${BBOX}););out center tags;`,
  places: `[out:json][timeout:180];node["place"~"^(suburb|neighbourhood|quarter|town|village|city_block|locality|hamlet)$"](${BBOX});out;`,
  boundaries: `[out:json][timeout:180];rel["boundary"="administrative"]["admin_level"~"^(4|5|6|7|8|9|10)$"](${BBOX});out geom;`,
};

await mkdir("data/raw", { recursive: true });
for (const [name, query] of Object.entries(QUERIES)) {
  let saved = false;
  for (const host of HOSTS) {
    try {
      const res = await fetch(host, {
        method: "POST",
        headers: { "User-Agent": "mosque-directory-import/0.1" },
        body: new URLSearchParams({ data: query }),
        signal: AbortSignal.timeout(200_000),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = await res.json();
      if (json.remark) throw new Error(json.remark);
      await writeFile(`data/raw/${name}.json`, JSON.stringify(json));
      console.log(`${name}: ${json.elements.length} elements from ${new URL(host).host}`);
      saved = true;
      break;
    } catch (err) {
      console.warn(`${name}: ${new URL(host).host} failed (${err.message})`);
    }
  }
  if (!saved) process.exitCode = 1;
}
