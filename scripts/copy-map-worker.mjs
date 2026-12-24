// MapLibre runs its tile parsing in a worker file that must be served as-is. Its version is part of the path (see map-setup.ts).
import { copyFile, mkdir, readFile, rm } from "node:fs/promises";
const { version } = JSON.parse(await readFile("node_modules/maplibre-gl/package.json", "utf8"));
await rm("public/maplibre", { recursive: true, force: true });
await mkdir(`public/maplibre/${version}`, { recursive: true });
for (const f of ["maplibre-gl-worker.mjs", "maplibre-gl-shared.mjs"]) await copyFile(`node_modules/maplibre-gl/dist/${f}`, `public/maplibre/${version}/${f}`);
