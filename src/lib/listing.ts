import { daysSince, type JamaatTimes, karachiDay, type Slot, STALE_DAYS, stillToCome, timesAge } from "./times";
import { urduPlace } from "./urdu-places";

/** One mosque in the list the browser downloads. Unknown values are left out to keep it small, and the slug is its key: random ids do not compress. */
export type Listing = {
  slug: string; en?: string; ur?: string; lat: number; lng: number; area?: string; town?: string;
  times?: JamaatTimes; jumuah?: boolean; women?: boolean; parking?: boolean; wheelchair?: boolean; verified?: true;
  /** The day the oldest of its times was last set or confirmed. */
  asOf?: string;
  /** Its times are from the other side of the start or end of Ramadan. */
  before?: true;
  /** Other names people search this spot by. */
  also?: string[];
};
type Source = {
  slug: string; nameEn: string | null; nameUr: string | null; latitude: number; longitude: number; area: string | null; town: string | null;
  times: JamaatTimes; holdsJumuah: boolean | null; womensSpace: boolean | null; parking: boolean | null; wheelchair: boolean | null; isVerified: boolean;
  timesDates: Partial<Record<Slot, string>>; timesUpdatedAt: Date | null; timesConfirmedAt: Date | null;
};
/** `season` is when Ramadan last began or ended. */
export const toListing = (m: Source, season: Date | null = null): Listing => { const age = timesAge(m); return {
  slug: m.slug, en: m.nameEn ?? undefined, ur: m.nameUr ?? undefined, lat: m.latitude, lng: m.longitude, area: m.area ?? undefined, town: m.town ?? undefined,
  times: Object.keys(m.times).length ? m.times : undefined, jumuah: m.holdsJumuah ?? undefined, women: m.womensSpace ?? undefined,
  parking: m.parking ?? undefined, wheelchair: m.wheelchair ?? undefined, verified: m.isVerified || undefined,
  asOf: age ? karachiDay(age.oldest) : undefined, before: (age && season && age.oldest < season) || undefined,
}; };
export const mayHaveChanged = (l: Listing, now: Date) => !!l.before || (!!l.asOf && daysSince(l.asOf, now) > STALE_DAYS);

export const FILTERS = ["times", "jumuah", "women", "parking", "wheelchair", "verified"] as const;
export type Filter = (typeof FILTERS)[number];

/**
 * Irons out the many ways the same name is spelled in English letters, so "madinah mosque" finds
 * "Madina Masjid" and "gulshan e iqbal" finds "Gulshan-e-Iqbal". Urdu text loses its vowel marks.
 */
export const fold = (s: string) =>
  s.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f\u064b-\u065f\u0670'’`]/g, "")
    .replace(/ي|ى/g, "ی").replace(/ك/g, "ک").replace(/[ہةه]/g, "ہ").replace(/أ|إ|آ/g, "ا")
    // Initials: "P.E.C.H.S." and "F B Area" are typed in every possible way.
    .replace(/\b([a-z])[. ]+(?=[a-z]\b)/g, "$1").replace(/\bdefense\b/g, "defence").replace(/\bj[ao]u?h?[ae]r\b/g, "johar").replace(/\bl[iy]+ari\b/g, "lyari")
    .replace(/\b(mosque|masjid|masjad)\b/g, "masjid").replace(/\bjam(ia|i|e|ey)\b/g, "jama")
    .replace(/[^a-z0-9\u0600-\u06ff]+/g, " ").replace(/ee/g, "i").replace(/oo/g, "u").replace(/([a-z])\1+/g, "$1").replace(/ah\b/g, "a").replace(/ph/g, "f")
    .replace(/\s+/g, " ").trim();
/** What the short names stand for, and the other names for the same place. */
const LONG: [RegExp, string][] = [
  [/\bPECHS\b/, "Pakistan Employees Cooperative Housing Society"], [/\bDHA\b/, "Defence Housing Authority"], [/\bFB Area\b/, "Federal B Area"],
  [/\bSMCHS\b/, "Sindhi Muslim Cooperative Housing Society"], [/\bKAECHS\b/, "Karachi Administration Employees Society"], [/^New Karachi Sector\b/, "North Karachi"],
  [/^Shahrah-e-Faisal$/, "Shara Sharea Faisal Drigh Road"], [/^M\.A\. Jinnah Road$/, "Bunder Road Mohammad Ali Jinnah"], [/Buffer ?zone/i, "Buffer Zone Bufferzone"],
];
const long = (name: string) => LONG.filter(([re]) => re.test(name)).map(([, s]) => s);
/** The same few hundred places come up thousands of times, so each is worked out once. */
const placeHays = new Map<string, string>();
const placeHay = (name: string) => {
  let hay = placeHays.get(name);
  // Folded one by one, or the end of one name and the start of the next would read as initials.
  if (hay === undefined) placeHays.set(name, hay = [name, ...long(name), urduPlace(name)].filter((x) => !!x).map((x) => fold(x!)).join(" "));
  return hay;
};
const nameHays = new Map<string, string>();
const nameHay = (name: string) => { let hay = nameHays.get(name); if (hay === undefined) nameHays.set(name, hay = fold(name)); return hay; };
export const haystack = (l: Listing) =>
  ` ${[...[l.en, l.ur].filter((x) => !!x).map((x) => nameHay(x!)), ...[l.area, l.town, ...(l.also ?? [])].filter((x) => !!x).map((x) => placeHay(x!))].join(" ")}`;
/** Prepares a search once, to try on many listings. */
export const matcher = (query: string) => {
  const q = fold(query), parts = q.split(" ").filter((w) => w !== "e" || q === w).map((w) => ` ${w}`), joined = q.replaceAll(" ", "");
  return (hay: string) => {
    if (!q || parts.every((w) => hay.includes(w))) return true;
    // Spaces left out, as in "gulshaneiqbal". It still has to begin where a word begins.
    if (!hay.replaceAll(" ", "").includes(joined)) return false;
    const words = hay.trim().split(" ");
    return words.some((_, i) => words.slice(i).join("").startsWith(joined));
  };
};
/** One letter wrong, missing, extra or swapped. */
const almost = (a: string, b: string) => {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  const x = a.slice(i), y = b.slice(i);
  return x.slice(1) === y.slice(1) || x.slice(1) === y || x === y.slice(1) || (x[0] === y[1] && x[1] === y[0] && x.slice(2) === y.slice(2));
};
/** For when nothing matches as typed: each longer word may have one letter wrong. */
export const nearMatcher = (query: string) => {
  const words = fold(query).split(" ").filter(Boolean);
  if (!words.some((w) => w.length > 3)) return () => false;
  return (hay: string) => {
    const there = hay.trim().split(" ");
    return words.every((w) => there.some((h) => h.startsWith(w) || (w.length > 3 && (almost(w, h) || (h.length > w.length && almost(w, h.slice(0, w.length)))))));
  };
};
/** True when the name itself has every word typed, whole: "gol masjid" is Gol Masjid before it is a mosque in Golimar. */
export const namedMatcher = (query: string) => {
  const words = fold(query).split(" ").filter(Boolean);
  return (l: Listing) => { const own = fold([l.en, l.ur, ...(l.also ?? [])].filter(Boolean).join(" ")).split(" "); return words.length > 0 && words.every((w) => own.includes(w)); };
};
export const matches = (hay: string, query: string) => matcher(query)(hay);

export type Point = { lat: number; lng: number };
export const metresBetween = (a: Point, b: Point) => {
  const r = Math.PI / 180;
  const x = (b.lng - a.lng) * r * Math.cos(((a.lat + b.lat) / 2) * r);
  return Math.hypot(x, (b.lat - a.lat) * r) * 6_371_000;
};
/**
 * Minutes to get there: on foot when it is close, otherwise by bike or car at 20 km/h with time to park. Roads are longer
 * than a straight line. A farther mosque never takes less time than a nearer one, so nothing near is hidden behind it.
 */
const ON_FOOT = 10;
export const travel = (metres: number): { minutes: number; walk: boolean } => {
  const walk = Math.ceil((metres * 1.3) / 80), ride = Math.ceil((metres * 1.4) / 333) + 3;
  return walk <= ON_FOOT ? { minutes: walk, walk: true } : { minutes: Math.max(ON_FOOT, ride), walk: false };
};
export type Reach = ReturnType<typeof stillToCome>[number] & ReturnType<typeof travel> & { easy: boolean };
/** How far ahead it is worth looking, in minutes. */
export const CATCH_WITHIN = 90;
/** The first jamaat at this mosque that somebody this far away can still get to, if there is one soon. */
export const reach = (l: Pick<Listing, "times" | "jumuah">, metres: number, now: Date): Reach | null => {
  if (!l.times) return null;
  const go = travel(metres), next = stillToCome(l.times, l.jumuah ?? null, now).find((x) => x.inMinutes >= go.minutes);
  return next && next.inMinutes <= CATCH_WITHIN ? { ...next, ...go, easy: next.inMinutes - go.minutes >= 10 } : null;
};
export const directionsUrl = (p: Point) => `https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lng}`;
