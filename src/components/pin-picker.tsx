"use client";
import { Crosshair, MapPin } from "lucide-react";
import type { Map as MapLibre } from "maplibre-gl";
import { useEffect, useId, useRef, useState } from "react";
import { useLang } from "@/i18n/client";
import type { Point } from "@/lib/listing";
import { KARACHI } from "@/lib/times";
import { createMap, mapWords } from "./map-setup";

/** The pin stays in the middle and the map moves under it, which is easier with a thumb than dragging a pin. */
export function PinPicker({ value, onChange }: { value: Point | null; onChange: (p: Point) => void }) {
  const { t } = useLang();
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<MapLibre | null>(null);
  const change = useRef(onChange);
  const start = useRef(value);
  const words = useRef(mapWords(t));
  const help = useId();
  const [drawn, setDrawn] = useState(false);
  const [failed, setFailed] = useState(false);
  const [note, setNote] = useState("");
  useEffect(() => { change.current = onChange; });
  useEffect(() => {
    let gone = false;
    let made: MapLibre | undefined;
    const opened = start.current, c = opened ?? KARACHI;
    createMap(box.current!, { center: [c.lng, c.lat], zoom: opened ? 16.5 : 11, locale: words.current }, () => { if (!gone) setFailed(true); }).then(({ map: m, lib }) => {
      made = m;
      if (gone) return m.remove();
      map.current = m;
      // The position arrived before the map did.
      if (start.current && start.current !== opened) m.jumpTo({ center: [start.current.lng, start.current.lat], zoom: 17 });
      m.addControl(new lib.NavigationControl({ showCompass: false }), "top-right");
      m.once("style.load", () => setDrawn(true));
      m.getCanvas().setAttribute("aria-describedby", help);
      // For anyone who finds dragging hard: a tap or click brings that spot under the pin.
      m.on("click", (e) => m.easeTo({ center: e.lngLat }));
      m.on("moveend", () => { const p = m.getCenter(); change.current({ lat: +p.lat.toFixed(6), lng: +p.lng.toFixed(6) }); });
    }).catch(() => { if (!gone) setFailed(true); });
    return () => { gone = true; map.current = null; made?.remove(); };
  }, [help]);
  const locate = () => {
    if (!navigator.geolocation) return setNote(t("form.pinNoLocation"));
    navigator.geolocation.getCurrentPosition(({ coords }) => {
      setNote("");
      // Set directly as well, so this still works when the map does not.
      const p = { lat: +coords.latitude.toFixed(6), lng: +coords.longitude.toFixed(6) };
      start.current = p;
      // Through the ref: more may have been typed while the phone was finding its position.
      change.current(p);
      map.current?.jumpTo({ center: [p.lng, p.lat], zoom: 17 });
    }, () => setNote(t("form.pinNoLocation")), { enableHighAccuracy: true, timeout: 12_000 });
  };
  return (
    <div>
      <div className="relative h-72 overflow-hidden rounded-[10px] border border-edge">
        <div ref={box} role="application" aria-label={t("form.pin")} className="h-full w-full" />
        {!drawn && !failed && <p className="pointer-events-none absolute inset-x-0 top-4 text-center text-soft">{t("home.mapLoading")}</p>}
        {failed ? <div className="absolute inset-0 grid place-content-center gap-2 bg-glaze p-4 text-center"><p>{t("form.pinNoMap")}</p>{value && <p role="status" className="num font-semibold" dir="ltr">{value.lat.toFixed(5)}, {value.lng.toFixed(5)}</p>}</div> : (
          <MapPin aria-hidden className="pointer-events-none absolute left-1/2 top-1/2 size-10 -translate-x-1/2 -translate-y-full fill-ochre text-cobalt-deep" />
        )}
      </div>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
        <p id={help} className="text-sm text-soft">{!failed && t("form.pinHelp")}</p>
        <button type="button" className="btn btn-plain" onClick={locate}><Crosshair aria-hidden className="size-4" />{t("form.pinHere")}</button>
      </div>
      {note && <p role="status" className="mt-1 text-sm text-brick">{note}</p>}
    </div>
  );
}
