import data from "./places-data.json";

const areas = data.areas as [string, number, number][];
const towns = data.towns as { name: string; ways: number[][] }[];

/** The neighbourhood and town a pin falls in. `town` is null outside Karachi. */
export function placeOf(lat: number, lng: number): { area: string | null; town: string | null } {
  let area: string | null = null, best = 2500;
  for (const [name, a, b] of areas) {
    const d = Math.hypot((b - lng) * Math.cos((lat * Math.PI) / 180), a - lat) * 111_195;
    if (d < best) [area, best] = [name, d];
  }
  const town = towns.find(({ ways }) => {
    let odd = false;
    for (const w of ways) for (let i = 2; i < w.length; i += 2) {
      const [y1, x1, y2, x2] = [w[i - 2]!, w[i - 1]!, w[i]!, w[i + 1]!];
      if (y1 > lat !== y2 > lat && lng < ((x2 - x1) * (lat - y1)) / (y2 - y1) + x1) odd = !odd;
    }
    return odd;
  });
  return { area, town: town?.name ?? null };
}
