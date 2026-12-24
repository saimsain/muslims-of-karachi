"use client";
import { List, LocateFixed, Map as MapIcon, Search, X } from "lucide-react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { useLang } from "@/i18n/client";
import { distanceText, prayerName, timeText } from "@/i18n/format";
import type { Key } from "@/i18n";
import { FILTERS, type Filter, haystack, type Listing, matcher, mayHaveChanged, metresBetween, type Point } from "@/lib/listing";
import { cityNow, dayStarts, KARACHI } from "@/lib/times";
import type { Bounds, Camera } from "./mosque-map";
import { NextLine } from "./next-line";
import { useMosques } from "./use-mosques";
import { useNow } from "./use-now";

const MosqueMap = dynamic(() => import("./mosque-map").then((m) => m.MosqueMap), { ssr: false });
const PAGE = 30;
type Props = { initialNow: string; towns: { town: string; n: number }[]; total: number; initial: { q: string; town: string; filters: Filter[] } };

/** How the page was left. Kept on its entry in the browser's history, so Back returns to the same place. */
type Left = { q: string; town: string; filters: Filter[]; view: "list" | "map"; shown: number; scroll: number; bounds: Bounds | null; selected: string | null; me: Point | null; camera: Camera | null };
const leftBehind = () => (window.history.state as { explorer?: Left } | null)?.explorer;
export function Explorer({ initialNow, towns, total, initial }: Props) {
  const { t, lang } = useLang();
  const now = useNow(initialNow);
  const { all, failed, retry } = useMosques();
  const [q, setQ] = useState(initial.q);
  const [town, setTown] = useState(initial.town);
  const [filters, setFilters] = useState<Filter[]>(initial.filters);
  const [me, setMe] = useState<Point | null>(null);
  const [locating, setLocating] = useState<"idle" | "busy" | "denied">("idle");
  const [bounds, setBounds] = useState<Bounds | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [shown, setShown] = useState(PAGE);
  const [view, setView] = useState<"list" | "map">("list");
  const [wide, setWide] = useState(false);
  const [mapFailed, setMapFailed] = useState(false);
  const [focus, setFocus] = useState<{ key: string; points: Point[]; zoom?: number } | null>(null);
  const cards = useRef<HTMLUListElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const [camera, setCamera] = useState<Camera | null>(null);
  const [ready, setReady] = useState(false);
  const scrollTo = useRef(0);
  const query = useDeferredValue(q);

  // The address is what counts: on Back, and offline, the page itself was made for a different search.
  /* eslint-disable react-hooks/set-state-in-effect -- only the browser knows these */
  useEffect(() => {
    const p = new URLSearchParams(window.location.search), left = leftBehind();
    const has = (p.get("has") ?? "").split(",");
    const place = left?.town ?? p.get("town") ?? "";
    setQ(left?.q ?? (p.get("q") ?? "").slice(0, 80));
    setTown(towns.some((x) => x.town === place) ? place : "");
    setFilters(left?.filters ?? FILTERS.filter((f) => has.includes(f)));
    if (left) {
      setView(left.view); setShown(left.shown); setBounds(left.bounds); setSelected(left.selected); setMe(left.me); setCamera(left.camera);
      scrollTo.current = left.scroll;
    }
    setReady(true);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- once, when the page opens
  }, []);
  /* eslint-enable react-hooks/set-state-in-effect */
  useEffect(() => {
    if (!all || !ready || !scrollTo.current) return;
    const y = scrollTo.current;
    scrollTo.current = 0;
    if (matchMedia("(min-width: 1024px)").matches) scroller.current?.scrollTo(0, y); else window.scrollTo(0, y);
  }, [all, ready]);
  const remember = () => {
    const scroll = wide ? scroller.current?.scrollTop ?? 0 : window.scrollY;
    const explorer: Left = { q, town, filters, view, shown, scroll, bounds, selected, me, camera };
    window.history.replaceState({ ...window.history.state, explorer }, "");
  };
  useEffect(() => {
    const m = matchMedia("(min-width: 1024px)");
    const on = () => setWide(m.matches);
    on();
    m.addEventListener("change", on);
    return () => m.removeEventListener("change", on);
  }, []);
  // Keep the address in step, so a search can be shared or reopened.
  useEffect(() => {
    if (!ready) return;
    const p = new URLSearchParams();
    if (query) p.set("q", query);
    if (town) p.set("town", town);
    if (filters.length) p.set("has", filters.join(","));
    window.history.replaceState(window.history.state, "", p.size ? `/?${p}` : "/");
  }, [ready, query, town, filters, lang]); // Next puts its own address back when the language changes.

  const hay = useMemo(() => new Map((all ?? []).map((l) => [l.slug, haystack(l)])), [all]);
  const nameOf = useCallback((l: Listing) => (lang === "ur" ? l.ur ?? l.en : l.en ?? l.ur) ?? "", [lang]);
  const found = useMemo(() => {
    const hit = matcher(query);
    return (all ?? []).filter((l) => (!town || l.town === town) && filters.every((f) => (f === "times" ? !!l.times : l[f] === true)) && hit(hay.get(l.slug)!));
  }, [all, town, filters, hay, query]);
  const listed = useMemo(() => {
    const seen = bounds ? found.filter((l) => l.lng >= bounds.w && l.lng <= bounds.e && l.lat >= bounds.s && l.lat <= bounds.n) : found;
    const from = me ?? (bounds ? { lat: (bounds.s + bounds.n) / 2, lng: (bounds.w + bounds.e) / 2 } : null);
    if (from) return seen.map((l) => ({ l, d: metresBetween(from, l) })).sort((a, b) => a.d - b.d);
    const rank = (l: Listing) => (l.times ? 0 : 1) + (l.verified ? 0 : 2);
    return seen.map((l) => ({ l, d: metresBetween(KARACHI, l) })).sort((a, b) => rank(a.l) - rank(b.l) || a.d - b.d);
  }, [found, bounds, me]);

  const reset = () => { setShown(PAGE); setBounds(null); setSelected(null); };
  const jump = (points: Point[], key: string, zoom?: number) => setFocus({ key: `${key}:${Date.now()}`, points, zoom });
  const pickTown = (name: string) => {
    setTown(name); reset();
    jump((all ?? []).filter((l) => !name || l.town === name), `town:${name}`);
  };
  const toggle = (f: Filter) => { setFilters((x) => (x.includes(f) ? x.filter((y) => y !== f) : [...x, f])); reset(); };
  const locate = () => {
    if (!navigator.geolocation) return setLocating("denied");
    setLocating("busy");
    navigator.geolocation.getCurrentPosition(({ coords }) => {
      const p = { lat: coords.latitude, lng: coords.longitude };
      setLocating("idle"); setMe(p); setTown(""); reset(); jump([p], "me", 14.5);
    }, () => setLocating("denied"), { enableHighAccuracy: true, timeout: 12_000, maximumAge: 60_000 });
  };
  const select = useCallback((id: string | null) => {
    setSelected(id);
    if (id) requestAnimationFrame(() => cards.current?.querySelector(`[data-id="${id}"]`)?.scrollIntoView({ block: "nearest", behavior: "smooth" }));
  }, []);
  const onMove = useCallback((b: Bounds, c: Camera) => { setBounds(b); setCamera(c); setShown(PAGE); setFocus(null); }, []);
  const onFail = useCallback(() => { setMapFailed(true); setView("list"); }, []);

  const city = cityNow(now);
  const starts = dayStarts(now);
  const prayer = prayerName(t, city.slot);
  const chosen = selected ? found.find((l) => l.slug === selected) : undefined;
  // A chosen mosque is always on the list, even when it falls outside the first page.
  const visible = listed.slice(0, shown);
  if (chosen && !visible.some((x) => x.l.slug === chosen.slug)) visible.unshift({ l: chosen, d: metresBetween(me ?? KARACHI, chosen) });
  const showMap = (wide || view === "map") && !mapFailed;
  const filtered = !!(q || town || filters.length);
  // On a phone the map and the list take turns, so the list has to say when the map is still limiting it.
  const limited = !!bounds && listed.length < found.length;
  const showAll = () => { reset(); jump(found, "all"); };

  return (
    <div onClickCapture={(e) => { if ((e.target as Element).closest("a")) remember(); }} className="lg:grid lg:h-[calc(100dvh-4rem)] lg:grid-cols-[minmax(24rem,31rem)_1fr]">
      <section className={`flex min-h-0 flex-col ${view === "map" ? "max-lg:hidden" : ""}`} aria-label={t("nav.find")}>
        <div className="border-b border-line bg-paper px-4 pb-3 pt-4">
          <h1 className="text-2xl sm:text-[1.75rem]">{t(city.begun ? "home.begun" : "home.next", { prayer })}</h1>
          <p className="mt-1 text-soft">
            {city.slot === "asr" ? t("home.asrStarts", { time: timeText(t, starts.asr), hanafi: timeText(t, starts.asrHanafi) }) : t("home.starts", { time: timeText(t, city.startsAt) })}
          </p>
          <div className="mt-4 flex gap-2">
            <label className="relative grow">
              <span className="sr-only">{t("home.search")}</span>
              <Search aria-hidden className="pointer-events-none absolute start-3 top-1/2 size-5 -translate-y-1/2 text-soft" />
              <input className="field !ps-10" type="search" value={q} placeholder={t("home.search")} onChange={(e) => { setQ(e.target.value); reset(); }} />
            </label>
            <button type="button" className="btn btn-main shrink-0 !px-3.5" onClick={locate} disabled={locating === "busy"}>
              <LocateFixed aria-hidden className="size-5" />{t("home.near")}
            </button>
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            <label className="contents">
              <span className="sr-only">{t("home.town")}</span>
              <select className="min-h-10 rounded-lg border border-[#b9c7d3] bg-paper px-2 text-sm" value={town} onChange={(e) => pickTown(e.target.value)}>
                <option value="">{t("home.allTowns")}</option>
                {towns.map((x) => <option key={x.town} value={x.town}>{x.town} ({x.n})</option>)}
              </select>
            </label>
            {FILTERS.map((f) => (
              <button key={f} type="button" aria-pressed={filters.includes(f)} onClick={() => toggle(f)}
                className={`min-h-10 rounded-lg border px-3 text-sm transition-colors ${filters.includes(f) ? "border-cobalt bg-cobalt text-white" : "border-[#b9c7d3] bg-paper hover:border-cobalt"}`}>
                {t(`filter.${f}` as Key)}
              </button>
            ))}
          </div>
          <p className="mt-3 text-sm text-soft" role="status">
            {locating === "busy" ? t("home.locating") : locating === "denied" ? <span className="text-brick">{t("home.noLocation")}</span> : (
              <>{all ? (listed.length === 1 ? t("home.countOne") : t("home.count", { n: listed.length.toLocaleString("en") })) : t("home.count", { n: total.toLocaleString("en") })}
                {limited && ` ${t("home.inView")}`}{me && ` · ${t("home.nearOn")}`}</>
            )}
            {limited && <button type="button" className="link ms-2 min-h-8" onClick={showAll}>{t("home.showAll")}</button>}
            {filtered && <button type="button" className="link ms-2 inline-flex items-center gap-1" onClick={() => { setQ(""); setFilters([]); pickTown(""); }}><X aria-hidden className="size-3.5" />{t("home.clear")}</button>}
          </p>
          {mapFailed && <p className="mt-2 text-sm">{t("home.mapError")} <button type="button" className="link" onClick={() => setMapFailed(false)}>{t("home.retry")}</button></p>}
        </div>
        <div ref={scroller} className="min-h-0 grow pb-24 lg:overflow-y-auto lg:pb-4">
          {failed ? (
            <div className="p-6"><p>{t("home.loadError")}</p><button type="button" className="btn btn-plain mt-3" onClick={retry}>{t("home.retry")}</button></div>
          ) : !all ? <p className="p-6 text-soft">{t("home.loading")}</p> : !visible.length && limited ? (
            <div className="p-6"><p className="font-semibold">{t("home.noneHere")}</p><button type="button" className="btn btn-plain mt-4" onClick={showAll}>{t("home.showAll")}</button></div>
          ) : !visible.length ? (
            <div className="p-6"><p className="font-semibold">{t("home.none")}</p><p className="mt-1 text-soft">{t("home.noneHelp")}</p><Link href="/add" className="btn btn-plain mt-4">{t("nav.add")}</Link></div>
          ) : (
            <>
              <ul ref={cards} className="divide-y divide-line">
                {visible.map(({ l, d }) => {
                  const useUr = lang === "ur" ? !!l.ur : !l.en;
                  return (
                    <li key={l.slug} data-id={l.slug} className={`flex items-center gap-2 ${selected === l.slug ? "bg-ochre-pale" : "bg-paper hover:bg-[#f8fbfc]"}`}>
                      <Link href={`/m/${l.slug}`} prefetch={false} className="min-w-0 grow px-4 py-3">
                        <span className="flex items-baseline justify-between gap-3">
                          <span className="text-[1.08rem] font-semibold" lang={useUr ? "ur" : "en"} dir="auto">{useUr ? l.ur : l.en}</span>
                          {me && <span className="shrink-0 text-sm text-soft">{distanceText(t, d)}</span>}
                        </span>
                        <span className="block text-sm text-soft">{[l.area, l.town !== l.area && l.town].filter(Boolean).join(", ")}</span>
                        <span className="mt-0.5 block text-[.95rem]"><NextLine times={l.times} jumuah={l.jumuah} now={now} old={mayHaveChanged(l, now)} /></span>
                      </Link>
                      {!mapFailed && (
                        <button type="button" className="me-2 grid size-11 shrink-0 place-items-center rounded-lg text-soft hover:bg-glaze hover:text-cobalt" aria-label={`${t("card.locate")}: ${nameOf(l)}`}
                          onClick={() => { setSelected(l.slug); setView("map"); jump([l], l.slug, 16); }}><MapIcon aria-hidden className="size-5" /></button>
                      )}
                    </li>
                  );
                })}
              </ul>
              {listed.length > shown && <div className="p-4"><button type="button" className="btn btn-plain w-full" onClick={() => setShown((s) => s + PAGE)}>{t("home.more")}</button></div>}
            </>
          )}
        </div>
      </section>
      <section aria-label={t("home.map")} className={`relative ${showMap && !wide ? "h-[calc(100dvh-4rem)]" : ""} ${showMap ? "" : "hidden"}`}>
        {showMap && all && <MosqueMap items={found} selected={selected} me={me} focus={focus} start={camera} label={t("home.map")} nameOf={nameOf} onSelect={select} onMove={onMove} onFail={onFail} />}
        {chosen && (
          <div className="card absolute inset-x-3 bottom-28 z-10 p-4 shadow-lg lg:inset-x-auto lg:bottom-6 lg:start-6 lg:w-80">
            <p className="text-lg font-semibold" dir="auto">{nameOf(chosen)}</p>
            <p className="text-sm text-soft">{chosen.area ?? chosen.town}</p>
            <p className="mt-1"><NextLine times={chosen.times} jumuah={chosen.jumuah} now={now} old={mayHaveChanged(chosen, now)} /></p>
            <Link href={`/m/${chosen.slug}`} className="btn btn-main mt-3 w-full">{t("card.view")}</Link>
          </div>
        )}
      </section>
      {!mapFailed && (
        <button type="button" onClick={() => setView((v) => (v === "map" ? "list" : "map"))} className={`btn btn-main fixed ${view === "map" ? "bottom-14" : "bottom-5"} left-1/2 z-20 -translate-x-1/2 shadow-lg lg:!hidden`}>
          {view === "map" ? <List aria-hidden className="size-5" /> : <MapIcon aria-hidden className="size-5" />}{t(view === "map" ? "home.list" : "home.map")}
        </button>
      )}
    </div>
  );
}
