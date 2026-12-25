import type { Map as MapLibre, MapOptions } from "maplibre-gl";
import type { T } from "@/i18n";
import { KARACHI } from "@/lib/times";

export const MAP_STYLE = "https://tiles.openfreemap.org/styles/positron";
export const KARACHI_BOUNDS: [[number, number], [number, number]] = [[66.4, 24.5], [67.95, 25.75]];
/** The map's own buttons, in the reader's language. */
export const mapWords = (t: T) => ({ "Map.Title": t("home.map"), "NavigationControl.ZoomIn": t("map.zoomIn"), "NavigationControl.ZoomOut": t("map.zoomOut"), "AttributionControl.ToggleAttribution": t("map.credits") });
/** Loaded only when a map is shown: it is the largest script on the site. */
export async function createMap(container: HTMLElement, options: Partial<MapOptions>, onFail: () => void): Promise<{ map: MapLibre; lib: typeof import("maplibre-gl") }> {
  const lib = await import("maplibre-gl");
  // The version is in the path so that a stored copy of an older worker is never used with a newer map.
  lib.setWorkerUrl(`/maplibre/${lib.getVersion()}/maplibre-gl-worker.mjs`);
  const map = new lib.Map({
    container, style: MAP_STYLE, center: [KARACHI.lng, KARACHI.lat], zoom: 10.4, minZoom: 8.5, maxBounds: KARACHI_BOUNDS,
    attributionControl: { compact: true }, dragRotate: false, pitchWithRotate: false, touchPitch: false, ...options,
  });
  map.touchZoomRotate.disableRotation();
  // Without its style there is no map at all. After that, a lost tile now and then is normal.
  let over = false;
  const settle = () => { over = true; clearTimeout(timer); };
  const fail = () => { if (!over) { settle(); onFail(); } };
  const timer = setTimeout(fail, 20_000);
  map.once("style.load", settle);
  map.once("remove", settle);
  map.on("error", (e) => { console.warn("Map:", e.error?.message); fail(); });
  return { map, lib };
}
