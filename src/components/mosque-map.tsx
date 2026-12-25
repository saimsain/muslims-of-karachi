"use client";
import type { GeoJSONSource, Map as MapLibre, Marker } from "maplibre-gl";
import { useEffect, useRef, useState } from "react";
import { useLang } from "@/i18n/client";
import type { Listing, Point } from "@/lib/listing";
import { createMap, mapWords } from "./map-setup";

export type Bounds = { w: number; s: number; e: number; n: number };
export type Camera = { center: [number, number]; zoom: number };
type Props = {
  items: Listing[]; selected: string | null; me: Point | null; label: string;
  /** Changing `key` moves the map; the same key again does nothing. */
  focus: { key: string; points: Point[]; zoom?: number; /** Zoom out to it as well, not only in. */ exact?: boolean } | null;
  /** Where to open, when coming back to a map that had been moved. */
  start: Camera | null;
  nameOf: (l: Listing) => string; onSelect: (id: string | null) => void; onMove: (b: Bounds, c: Camera) => void; onFail: () => void;
};
const toData = (items: Listing[], nameOf: Props["nameOf"]) => ({
  type: "FeatureCollection" as const,
  features: items.map((l) => ({
    type: "Feature" as const, geometry: { type: "Point" as const, coordinates: [l.lng, l.lat] },
    properties: { id: l.slug, name: nameOf(l), known: !!l.times },
  })),
});

export function MosqueMap(props: Props) {
  const { t } = useLang();
  const words = useRef(mapWords(t));
  const [drawn, setDrawn] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<MapLibre | null>(null);
  const ready = useRef(false);
  /** Draws the visitor's own position. Set once there is a map to draw it on. */
  const showMe = useRef<(() => void) | null>(null);
  const latest = useRef(props);
  useEffect(() => { latest.current = props; });

  const focusNow = () => {
    const m = map.current, f = latest.current.focus;
    if (!m || !f?.points.length) return;
    if (f.points.length === 1) return void m.easeTo({ center: [f.points[0]!.lng, f.points[0]!.lat], zoom: f.exact ? f.zoom : Math.max(m.getZoom(), f.zoom ?? 15) });
    const lat = f.points.map((p) => p.lat), lng = f.points.map((p) => p.lng);
    m.fitBounds([[Math.min(...lng), Math.min(...lat)], [Math.max(...lng), Math.max(...lat)]], { padding: 50, maxZoom: 15 });
  };
  const paint = () => {
    const m = map.current, p = latest.current;
    if (!m || !ready.current) return;
    (m.getSource("mosques") as GeoJSONSource).setData(toData(p.items, p.nameOf));
    m.setFilter("chosen", ["==", ["get", "id"], p.selected ?? ""]);
    (m.getSource("chosen") as GeoJSONSource).setData(toData(p.items.filter((l) => l.slug === p.selected), p.nameOf));
  };

  useEffect(() => {
    let gone = false;
    let made: MapLibre | undefined;
    createMap(box.current!, { ...latest.current.start, locale: words.current }, () => { if (!gone) latest.current.onFail(); }).then(({ map: m, lib }) => {
      made = m;
      if (gone) return m.remove();
      map.current = m;
      let marker: Marker | undefined;
      showMe.current = () => {
        const me = latest.current.me;
        if (!me) return void marker?.remove();
        marker ??= new lib.Marker({ color: "#f0b429", scale: 0.8 });
        marker.setLngLat([me.lng, me.lat]).addTo(m);
      };
      showMe.current();
      m.addControl(new lib.NavigationControl({ showCompass: false }), "top-right");
      // As soon as the map can hold them, not when its last tile is in: on a weak connection that can take a minute.
      m.once("style.load", () => {
        const empty = { type: "FeatureCollection" as const, features: [] };
        m.addSource("mosques", { type: "geojson", data: empty, cluster: true, clusterRadius: 46, clusterMaxZoom: 14 });
        m.addSource("chosen", { type: "geojson", data: empty });
        m.addLayer({ id: "groups", type: "circle", source: "mosques", filter: ["has", "point_count"], paint: { "circle-color": "#1c3f94", "circle-opacity": 0.9, "circle-radius": ["step", ["get", "point_count"], 15, 20, 19, 100, 25], "circle-stroke-width": 3, "circle-stroke-color": "#ffffff" } });
        m.addLayer({ id: "group-counts", type: "symbol", source: "mosques", filter: ["has", "point_count"], layout: { "text-field": ["get", "point_count_abbreviated"], "text-font": ["Noto Sans Bold"], "text-size": 13, "text-allow-overlap": true }, paint: { "text-color": "#ffffff" } });
        // Filled when jamaat times are known, hollow when they are not.
        m.addLayer({ id: "pins", type: "circle", source: "mosques", filter: ["!", ["has", "point_count"]], paint: { "circle-color": ["case", ["get", "known"], "#0b747b", "#ffffff"], "circle-radius": ["interpolate", ["linear"], ["zoom"], 11, 5, 16, 9], "circle-stroke-width": 2.5, "circle-stroke-color": ["case", ["get", "known"], "#ffffff", "#1c3f94"] } });
        m.addLayer({ id: "names", type: "symbol", source: "mosques", minzoom: 14.5, filter: ["!", ["has", "point_count"]], layout: { "text-field": ["get", "name"], "text-font": ["Noto Sans Regular"], "text-size": 12.5, "text-offset": [0, 1.1], "text-anchor": "top", "text-max-width": 9 }, paint: { "text-color": "#13203a", "text-halo-color": "#ffffff", "text-halo-width": 1.6 } });
        m.addLayer({ id: "chosen", type: "circle", source: "chosen", paint: { "circle-color": "#1c3f94", "circle-radius": 11, "circle-stroke-width": 5, "circle-stroke-color": "#f0b429" } });
        ready.current = true;
        setDrawn(true);
        paint();
        focusNow();
      });
      m.on("click", (e) => {
        if (!ready.current) return;
        const around: [[number, number], [number, number]] = [[e.point.x - 12, e.point.y - 12], [e.point.x + 12, e.point.y + 12]];
        const [hit] = m.queryRenderedFeatures(around, { layers: ["pins", "groups"] });
        if (!hit) return latest.current.onSelect(null);
        const at = (hit.geometry as unknown as { coordinates: [number, number] }).coordinates;
        if (hit.properties.point_count) {
          void (m.getSource("mosques") as GeoJSONSource).getClusterExpansionZoom(hit.properties.cluster_id as number).then((zoom) => m.easeTo({ center: at, zoom: zoom + 0.3 }));
        } else latest.current.onSelect(hit.properties.id as string);
      });
      for (const layer of ["pins", "groups"]) {
        m.on("mouseenter", layer, () => { m.getCanvas().style.cursor = "pointer"; });
        m.on("mouseleave", layer, () => { m.getCanvas().style.cursor = ""; });
      }
      m.on("moveend", () => {
        // A map that failed or was put away still reports a last move, showing nothing. It must not empty the list.
        if (gone || !m.getContainer().clientWidth) return;
        const b = m.getBounds(), c = m.getCenter();
        latest.current.onMove({ w: b.getWest(), s: b.getSouth(), e: b.getEast(), n: b.getNorth() }, { center: [c.lng, c.lat], zoom: m.getZoom() });
      });
    }).catch((err) => { console.warn("Map unavailable", err); if (!gone) latest.current.onFail(); });
    return () => { gone = true; ready.current = false; map.current = null; showMe.current = null; made?.remove(); };
  }, []);

  useEffect(paint, [props.items, props.selected]);
  const key = props.focus?.key;
  useEffect(focusNow, [key]);
  useEffect(() => { showMe.current?.(); }, [props.me]);

  return (
    <>
      <div ref={box} role="application" aria-label={props.label} className="h-full w-full" />
      {!drawn && <p className="pointer-events-none absolute inset-x-0 top-1/3 text-center text-soft">{t("home.mapLoading")}</p>}
    </>
  );
}
