"use client";
import { Footprints, List, LocateFixed, Map as MapIcon, Search, X } from "lucide-react";
import Link from "next/link";
import { type ComponentProps, type ComponentType, useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { useLang } from "@/i18n/client";
import { distanceText, prayerName, timeText } from "@/i18n/format";
import type { Key } from "@/i18n";
import { FILTERS, type Filter, haystack, type Listing, matcher, mayHaveChanged, metresBetween, namedMatcher, nearMatcher, type Point, type Reach, reach } from "@/lib/listing";
import { cityNow, dayStarts, KARACHI } from "@/lib/times";
import { placeText } from "@/lib/urdu-places";
import type { Bounds, Camera, MosqueMap } from "./mosque-map";
import { NextLine } from "./next-line";
import { useEarly, useStarted } from "./early";
import { useMosques } from "./use-mosques";
import { useNow } from "./use-now";

const PAGE = 30;
/** `first` is the top of the plain list, sent with the page so there is something to read before the whole list arrives. */
type Props = { first: Listing[]; initialNow: string; towns: { town: string; n: number }[]; total: number; initial: { q: string; town: string; filters: Filter[] } };

/** Where the visitor is, and when that was found out. */
type Here = Point & { at: number };
/** How long a position is good for saying "leave now". People move. */
const POSITION_MS = 5 * 60_000;
const whereAmI = (maximumAge = 60_000) => new Promise<Here>((found, lost) => navigator.geolocation
  ? navigator.geolocation.getCurrentPosition(({ coords }) => found({ lat: coords.latitude, lng: coords.longitude, at: Date.now() }), lost, { enableHighAccuracy: true, timeout: 12_000, maximumAge })
  : lost(new Error("no geolocation")));

/** How the page was left. Kept on its entry in the browser's history, so Back returns to the same place. */
type Left = { q: string; town: string; filters: Filter[]; catching?: boolean; view: "list" | "map"; shown: number; scroll: number; bounds: Bounds | null; selected: string | null; me: Here | null; camera: Camera | null };
const leftBehind = () => (window.history.state as { explorer?: Left } | null)?.explorer;
export function Explorer({ first, initialNow, towns, total, initial }: Props) {
  const { t, lang } = useLang();
  const now = useNow(initialNow);
  const { all, failed, old, retry } = useMosques();
  const [q, setQ] = useState(initial.q);
  const [town, setTown] = useState(initial.town);
  const [filters, setFilters] = useState<Filter[]>(initial.filters);
  const [me, setMe] = useState<Here | null>(null);
  /** Showing only the jamaats that can still be reached from here. */
  const [catching, setCatching] = useState(false);
  const [locating, setLocating] = useState<"idle" | "busy" | "denied">("idle");
  const [bounds, setBounds] = useState<Bounds | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [shown, setShown] = useState(PAGE);
  const [view, setView] = useState<"list" | "map">("list");
  const [wide, setWide] = useState(false);
  const [mapFailed, setMapFailed] = useState(false);
  const [MapView, setMapView] = useState<ComponentType<ComponentProps<typeof MosqueMap>> | null>(null);
  const chosenCard = useRef<HTMLDivElement>(null);
  const toCard = useRef(false);
  const [focus, setFocus] = useState<{ key: string; points: Point[]; zoom?: number; exact?: boolean } | null>(null);
  const cards = useRef<HTMLUListElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const [camera, setCamera] = useState<Camera | null>(null);
  const [ready, setReady] = useState(false);
  const scrollTo = useRef(0);
  const top = useRef<HTMLElement>(null);
  useEarly(top);
  const locator = useStarted(locating === "busy");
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
      setView(left.view); setShown(left.shown); setBounds(left.bounds); setSelected(left.selected); setMe(left.me); setCatching(!!left.catching && !!left.me); setCamera(left.camera);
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
    const explorer: Left = { q, town, filters, catching, view, shown, scroll, bounds, selected, me, camera };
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
    // What Back would return to has to keep up as well, or a search changed since then comes back.
    const left = leftBehind(), state = left ? { ...window.history.state, explorer: { ...left, q: query, town, filters, catching, me, view, bounds, selected } } : window.history.state;
    const address = p.size ? `/?${p}` : "/";
    if (left || address !== window.location.pathname + window.location.search) window.history.replaceState(state, "", address);
  }, [ready, query, town, filters, catching, me, view, bounds, selected, lang]); // Next puts its own address back when the language changes.

  const hay = useMemo(() => new Map((all ?? []).map((l) => [l.slug, haystack(l)])), [all]);
  const nameOf = useCallback((l: Listing) => (lang === "ur" ? l.ur ?? l.en : l.en ?? l.ur) ?? "", [lang]);
  /** Whether the position is recent enough to give advice from. */
  const sure = !!me && now.getTime() - me.at < POSITION_MS;
  const asking = useRef(false);
  // While showing what can be reached, an old position is looked up again as soon as somebody is looking.
  useEffect(() => {
    if (!ready || !catching || sure || asking.current || document.visibilityState !== "visible") return;
    asking.current = true;
    whereAmI(0).then(setMe, () => { setCatching(false); setLocating("denied"); }).finally(() => { asking.current = false; });
  }, [ready, catching, sure, now]);
  const minute = Math.floor(now.getTime() / 60_000);
  /** The jamaats within reach, worked out again each minute. */
  const inReach = useMemo(() => {
    if (!catching || !me) return null;
    const at = new Date(minute * 60_000);
    return new Map((all ?? []).flatMap((l): [string, Reach][] => { const r = l.times && reach(l, metresBetween(me, l), at); return r ? [[l.slug, r]] : []; }));
  }, [all, catching, me, minute]);
  const { named, close } = useMemo(() => {
    const hit = matcher(query), exact = (all ?? []).filter((l) => hit(hay.get(l.slug)!));
    if (exact.length || !all) return { named: exact, close: false };
    // Nothing is spelled that way, so look for what is nearly spelled that way.
    const near = nearMatcher(query), nearly = all.filter((l) => near(hay.get(l.slug)!));
    return { named: nearly, close: nearly.length > 0 };
  }, [all, hay, query]);
  const found = useMemo(() => named.filter((l) => (!town || l.town === town) && filters.every((f) => (f === "times" ? !!l.times : l[f] === true)) && (!inReach || inReach.has(l.slug))), [named, town, filters, inReach]);
  const listed = useMemo(() => {
    // What can be reached is the question then, not what the map happens to show.
    if (inReach && me) return found.map((l) => ({ l, d: metresBetween(me, l), r: inReach.get(l.slug)! })).sort((a, b) => a.r.inMinutes + a.r.minutes - b.r.inMinutes - b.r.minutes || a.d - b.d);
    const seen = bounds ? found.filter((l) => l.lng >= bounds.w && l.lng <= bounds.e && l.lat >= bounds.s && l.lat <= bounds.n) : found;
    const from = me ?? (bounds ? { lat: (bounds.s + bounds.n) / 2, lng: (bounds.w + bounds.e) / 2 } : null);
    if (from) return seen.map((l) => ({ l, d: metresBetween(from, l) })).sort((a, b) => a.d - b.d);
    const byName = namedMatcher(query);
    const rank = (l: Listing) => (l.times ? 0 : 1) + (l.verified ? 0 : 2) + (byName(l) ? 0 : 4);
    return seen.map((l) => ({ l, d: metresBetween(KARACHI, l), r: rank(l) })).sort((a, b) => a.r - b.r || a.d - b.d);
  }, [found, bounds, me, inReach, query]);

  const reset = () => { setShown(PAGE); setBounds(null); setSelected(null); setLocating((x) => (x === "denied" ? "idle" : x)); };
  const jump = (points: Point[], key: string, zoom?: number, exact?: boolean) => setFocus({ key: `${key}:${Date.now()}`, points, zoom, exact });
  const pickTown = (name: string) => {
    setTown(name); reset();
    jump((all ?? []).filter((l) => !name || l.town === name), `town:${name}`);
  };
  const toggle = (f: Filter) => { setFilters((x) => (x.includes(f) ? x.filter((y) => y !== f) : [...x, f])); reset(); };
  const locate = (toCatch: boolean) => {
    setLocating("busy");
    whereAmI().then((p) => {
      setLocating("idle"); setMe(p); setTown(""); reset(); setCatching(toCatch); jump([p], "me", toCatch ? 12 : 14.5, toCatch);
    }, () => setLocating("denied"));
  };
  const select = useCallback((id: string | null) => {
    setSelected(id);
    if (id) requestAnimationFrame(() => cards.current?.querySelector(`[data-id="${id}"]`)?.scrollIntoView({ block: "nearest", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }));
  }, []);
  const onMove = useCallback((b: Bounds, c: Camera) => { setBounds(b); setCamera(c); setShown(PAGE); setFocus(null); }, []);
  const onFail = useCallback(() => { setMapFailed(true); setView("list"); setBounds(null); }, []);

  const city = cityNow(now);
  const starts = dayStarts(now);
  const prayer = prayerName(t, city.slot);
  // Looked up in the whole list: its jamaat may slip out of reach while somebody is reading its card.
  const chosen = useMemo(() => (selected ? all?.find((l) => l.slug === selected) : undefined), [all, selected]);
  const pins = useMemo(() => (chosen && !found.includes(chosen) ? [...found, chosen] : found), [chosen, found]);
  // A chosen mosque is always on the list, even when it falls outside the first page.
  const visible: { l: Listing; d: number }[] = listed.slice(0, shown);
  if (chosen && !visible.some((x) => x.l.slug === chosen.slug)) visible.unshift({ l: chosen, d: metresBetween(me ?? KARACHI, chosen) });
  const showMap = (wide || view === "map") && !mapFailed;
  const filtered = !!(q || town || filters.length || catching);
  // Until the whole list is here, the top of it. A search has to wait for the rest.
  const early = !all && !filtered && !me ? first.map((l) => ({ l, d: metresBetween(KARACHI, l) })) : null;
  const rows = early ?? visible;
  // On a phone the map and the list take turns, so the list has to say when the map is still limiting it.
  const limited = !!bounds && !catching && listed.length < found.length;
  const showAll = () => { reset(); jump(found, "all"); };
  useEffect(() => {
    if (!showMap || MapView) return;
    let gone = false;
    import("./mosque-map").then((m) => { if (!gone) setMapView(() => m.MosqueMap); }).catch(() => { if (!gone) onFail(); });
    return () => { gone = true; };
  }, [showMap, MapView, onFail]);
  // The button pressed in the list is hidden with it, so the focus goes to what it opened.
  useEffect(() => { if (view === "map" && toCard.current) { toCard.current = false; chosenCard.current?.focus({ preventScroll: true }); } }, [view]);

  return (
    <div onClickCapture={(e) => { if ((e.target as Element).closest("a")) remember(); }} className="lg:grid lg:h-[calc(100dvh-4rem)] lg:grid-cols-[minmax(24rem,31rem)_1fr]">
      <section ref={top} className={`flex min-h-0 flex-col ${view === "map" ? "max-lg:hidden" : ""}`} aria-label={t("nav.find")}>
        <div className="border-b border-line bg-paper px-4 pb-3 pt-4">
          <h1 className="text-2xl sm:text-[1.75rem]">{t(city.begun ? "home.begun" : "home.next", { prayer })}</h1>
          <p className="mt-1 text-soft">
            {city.slot === "asr" ? t("home.asrStarts", { time: timeText(t, starts.asr), hanafi: timeText(t, starts.asrHanafi) }) : t("home.starts", { time: timeText(t, city.startsAt) })}
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <label className="relative w-full">
              <span className="sr-only">{t("home.search")}</span>
              <Search aria-hidden className="pointer-events-none absolute start-3 top-1/2 size-5 -translate-y-1/2 text-soft" />
              <input className="field !ps-10" type="search" value={q} placeholder={t("home.search")} onChange={(e) => { setQ(e.target.value); reset(); }} />
            </label>
            <button type="button" className={`btn grow !px-3.5 ${catching ? "btn-plain" : "btn-main"}`} onClick={() => locate(false)} {...locator}>
              <LocateFixed aria-hidden className="size-5" />{t("home.near")}
            </button>
            <button type="button" aria-pressed={catching} className={`btn grow !px-3.5 ${catching ? "btn-main" : "btn-plain"}`} onClick={() => { if (catching) { setCatching(false); reset(); } else locate(true); }} {...locator}>
              <Footprints aria-hidden className="size-5" />{t("catch.on")}
            </button>
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            <label className="contents">
              <span className="sr-only">{t("home.town")}</span>
              <select className="min-h-11 rounded-lg border border-edge bg-paper px-2 text-sm" value={town} onChange={(e) => pickTown(e.target.value)}>
                <option value="">{t("home.allTowns")}</option>
                {towns.map((x) => <option key={x.town} value={x.town}>{placeText(lang, x.town)} ({x.n})</option>)}
              </select>
            </label>
            {FILTERS.map((f) => (
              <button key={f} type="button" aria-pressed={filters.includes(f)} onClick={() => toggle(f)}
                className={`min-h-11 rounded-lg border px-3 text-sm transition-colors ${filters.includes(f) ? "border-cobalt bg-cobalt text-white" : "border-edge bg-paper hover:border-cobalt"}`}>
                {t(`filter.${f}` as Key)}
              </button>
            ))}
          </div>
          <p className="mt-3 text-sm text-soft" role="status">
            {locating === "denied" && <span className="block text-brick">{t("home.noLocation")}</span>}
            {locating === "busy" || (catching && !sure) ? t("home.locating") : (
              !all && !early ? !failed && t("home.loading") : <>{all ? (listed.length === 1 ? t("home.countOne") : t("home.count", { n: listed.length.toLocaleString("en") })) : t("home.count", { n: total.toLocaleString("en") })}
                {limited && ` ${t("home.inView")}`}{me && !catching && ` · ${t("home.nearOn")}`}</>
            )}
            {limited && <button type="button" className="link tap ms-2" onClick={showAll}>{t("home.showAll")}</button>}
            {filtered && <button type="button" className="link tap ms-2 gap-1" onClick={() => { setQ(""); setFilters([]); setCatching(false); pickTown(""); }}><X aria-hidden className="size-3.5" />{t("home.clear")}</button>}
          </p>
          {catching && <p className="text-sm text-soft">{t("catch.help")}</p>}
          {close && !!listed.length && <p className="mt-1 text-sm font-semibold">{t("home.close")}</p>}
          {mapFailed && <p className="mt-2 text-sm">{t("home.mapError")} <button type="button" className="link tap" onClick={() => { setMapFailed(false); if (!wide) setView("map"); }}>{t("home.retry")}</button></p>}
        </div>
        <div ref={scroller} className="min-h-0 grow pb-24 lg:overflow-y-auto lg:pb-4">
          {(failed || old) && <div role="alert" className={rows.length ? "border-b border-line px-4 py-3 text-sm" : "p-6"}><p>{t(old ? "home.oldList" : "home.loadError")}</p><button type="button" className={rows.length ? "link tap" : "btn btn-plain mt-3"} onClick={retry}>{t("home.retry")}</button></div>}
          {failed && !early ? null : !all && !early ? <p className="p-6 text-soft">{t("home.loading")}</p> : !rows.length && !!inReach?.size ? (
            <div className="p-6"><p className="font-semibold">{t("catch.noMatch")}</p><button type="button" className="btn btn-plain mt-4" onClick={() => { setQ(""); setFilters([]); setTown(""); reset(); }}>{t("catch.clear")}</button></div>
          ) : !rows.length && catching ? (
            <div className="p-6"><p className="font-semibold">{t("catch.none")}</p><p className="mt-1 text-soft">{t("catch.noneHelp", { n: (all ?? []).filter((l) => l.times).length })}</p><button type="button" className="btn btn-plain mt-4" onClick={() => { setCatching(false); reset(); if (me) jump([me], "me", 14.5); }}>{t("catch.near")}</button></div>
          ) : !rows.length && limited ? (
            <div className="p-6"><p className="font-semibold">{t("home.noneHere")}</p><button type="button" className="btn btn-plain mt-4" onClick={showAll}>{t("home.showAll")}</button></div>
          ) : !rows.length ? (
            <div className="p-6"><p className="font-semibold">{t("home.none")}</p><p className="mt-1 text-soft">{t("home.noneHelp")}</p><Link href="/add" className="btn btn-plain mt-4">{t("nav.add")}</Link></div>
          ) : (
            <>
              <ul ref={cards} className="divide-y divide-line">
                {rows.map(({ l, d }) => {
                  const useUr = lang === "ur" ? !!l.ur : !l.en;
                  return (
                    <li key={l.slug} data-id={l.slug} className={`flex items-center gap-2 ${selected === l.slug ? "bg-ochre-pale" : "bg-paper hover:bg-[#f8fbfc]"}`}>
                      <Link href={`/m/${l.slug}`} prefetch={false} className="min-w-0 grow px-4 py-3">
                        <span className="flex items-baseline justify-between gap-3">
                          <span className="text-[1.08rem] font-semibold" lang={useUr ? "ur" : "en"} dir="auto">{useUr ? l.ur : l.en}</span>
                          {me && <span className="shrink-0 text-sm text-soft">{distanceText(t, d)}</span>}
                        </span>
                        <span className="block text-sm text-soft">{placeText(lang, l.area, l.town)}</span>
                        <span className="mt-0.5 block text-[.95rem]"><NextLine times={l.times} jumuah={l.jumuah} now={now} old={mayHaveChanged(l, now)} metres={me && sure ? d : undefined} /></span>
                      </Link>
                      {!mapFailed && (
                        <button type="button" className="me-2 grid size-11 shrink-0 place-items-center rounded-lg text-soft hover:bg-glaze hover:text-cobalt" aria-label={`${t("card.locate")}: ${nameOf(l)}`}
                          onClick={() => { setSelected(l.slug); toCard.current = !wide; setView("map"); jump([l], l.slug, 16); }}><MapIcon aria-hidden className="size-5" /></button>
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
        {showMap && !(MapView && all) && (!failed ? <p className="absolute inset-x-0 top-1/3 text-center text-soft">{t("home.mapLoading")}</p>
          // Side by side, the list already says so.
          : !wide && <div role="alert" className="absolute inset-x-0 top-1/3 px-6 text-center"><p>{t("home.loadError")}</p><button type="button" className="btn btn-plain mt-3" onClick={retry}>{t("home.retry")}</button></div>)}
        {showMap && all && MapView && <MapView key={lang} items={pins} selected={selected} me={me} focus={focus} start={camera} label={t("home.map")} nameOf={nameOf} onSelect={select} onMove={onMove} onFail={onFail} />}
        {chosen && (
          <div ref={chosenCard} tabIndex={-1} className="card absolute inset-x-3 bottom-28 z-10 p-4 shadow-lg lg:inset-x-auto lg:bottom-6 lg:start-6 lg:w-80">
            <p className="text-lg font-semibold" dir="auto">{nameOf(chosen)}</p>
            <p className="text-sm text-soft">{placeText(lang, chosen.area ?? chosen.town)}</p>
            <p className="mt-1"><NextLine times={chosen.times} jumuah={chosen.jumuah} now={now} old={mayHaveChanged(chosen, now)} metres={me && sure ? metresBetween(me, chosen) : undefined} /></p>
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
