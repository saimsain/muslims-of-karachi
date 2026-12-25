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

/** Single letters in a row, as in "P.E.C.H.S." or "F B Area", which are typed in every possible way. */
const joinInitials = (s: string) => s.replace(/\b[a-z](?:[. ]+[a-z]\b)+/g, (run, at: number) => {
  const letters = run.match(/[a-z]/g)!, before = /([a-z]+)[^a-z0-9]*$/.exec(s.slice(0, at))?.[1];
  // "Block A S.M.C.H.S." has a letter of its own first, and so has "masjid e t...", still being typed.
  const own = before && (/^(block|sector|phase)$/.test(before) || (letters[0] === "e" && before.length > 1));
  return own ? `${letters[0]} ${letters.slice(1).join("")}` : letters.join("");
});
/**
 * Irons out the many ways the same name is spelled in English letters, so "madinah mosque" finds
 * "Madina Masjid" and "gulshan e iqbal" finds "Gulshan-e-Iqbal". Urdu text loses its vowel marks.
 */
export const fold = (s: string) =>
  joinInitials(s.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f\u064b-\u065f\u0670'’`]/g, "")
    .replace(/[\u0660-\u0669\u06f0-\u06f9]/g, (d) => String(d.charCodeAt(0) & 15))
    .replace(/ي|ى/g, "ی").replace(/ك/g, "ک").replace(/[ہةه]/g, "ہ").replace(/أ|إ|آ/g, "ا"))
    .replace(/\bdefense\b/g, "defence").replace(/j[ao]u/g, "jo").replace(/joh?[ae]r/g, "johar").replace(/\bl[iy]+ari\b/g, "lyari").replace(/\brd\b/g, "road")
    .replace(/\b(mosque|masjid|masjad)\b/g, "masjid").replace(/\bjam(ia|i|e|ey)\b/g, "jama")
    .replace(/[^a-z0-9\u0600-\u06ff]+/g, " ").replace(/ee/g, "i").replace(/oo/g, "u").replace(/([a-z])\1+/g, "$1").replace(/ah\b/g, "a").replace(/ph/g, "f")
    // "13-D/2", "13D 2" and "13 D 2" are one block.
    .replace(/(\d)(?=[a-z\u0600-\u06ff])/g, "$1 ").replace(/([a-z\u0600-\u06ff])(?=\d)/g, "$1 ")
    .replace(/\s+/g, " ").trim();

/** Other names for a place, found only when typed as a phrase: "ali masjid" is not about Mohammad Ali Jinnah Road. */
const ALIASES: [RegExp, string[]][] = [
  [/\bPECHS\b/, ["Pakistan Employees Cooperative Housing Society", "Pakistan Employees Society", "Pakistan Employees"]],
  [/\bDHA\b/, ["Defence Housing Authority", "Defence", "ڈیفنس"]],
  [/\bFB Area\b/, ["Federal B Area", "فیڈرل بی ایریا"]],
  [/\bSMCHS\b/, ["Sindhi Muslim Cooperative Housing Society", "Sindhi Muslim Society", "Sindhi Muslim"]],
  [/\bKAECHS\b/, ["Karachi Administration Employees Society", "Karachi Administration Society"]],
  [/^New Karachi Sector\b/, ["North Karachi", "نارتھ کراچی"]],
  [/Buffer ?zone/i, ["Buffer Zone", "Bufferzone"]],
];
/** A road runs through many places, so it is never mixed with the words of another name either. */
const ROADS: Record<string, string[]> = {
  "Shahrah-e-Faisal": ["Shara Faisal", "Shahra Faisal", "Sharea Faisal", "Drigh Road", "شارع فیصل", "Shahrahefaisal"],
  "I.I. Chundrigar Road": ["Chundrigar Road"], "M.A. Jinnah Road": ["Jinnah Road", "Mohammad Ali Jinnah Road", "Bunder Road", "جناح روڈ"],
  "Tariq Road": [], "Burns Road": [], "University Road": [], "Shahrah-e-Pakistan": ["Shahrahepakistan"], "Rashid Minhas Road": ["Minhas Road"],
};
/** Words on their own that could be the start of anybody's name. */
const COMMON = /^(mohamad|ali|pakistan|karachi| )*$/;
const isLink = (w: string) => w === "e";
const wordsOf = (folded: string) => folded.split(" ").filter((w) => !!w && !isLink(w));

/** What one listing can be found by: words in any order, and phrases that only count as a whole. */
export type Hay = { words: string; phrases: string[] };
/** The same few hundred places come up thousands of times, so each is worked out once. */
const places = new Map<string, Hay>();
const placeHay = (name: string): Hay => {
  let hay = places.get(name);
  if (!hay) {
    const own = [name, urduPlace(name)].filter((x) => !!x).map((x) => fold(x!)), road = ROADS[name];
    const phrases = road ? [...own, ...road.map(fold)] : ALIASES.filter(([re]) => re.test(name)).flatMap(([, list]) => list.map(fold));
    places.set(name, hay = { words: road ? "" : own.join(" "), phrases: [...new Set(phrases)] });
  }
  return hay;
};
const names = new Map<string, string>();
const nameHay = (name: string) => { let hay = names.get(name); if (hay === undefined) names.set(name, hay = fold(name)); return hay; };
export const haystack = (l: Listing): Hay => {
  const at = [l.area, l.town, ...(l.also ?? [])].filter((x) => !!x).map((x) => placeHay(x!));
  // Folded one by one, or the end of one name and the start of the next would read as initials.
  return { words: ` ${[...[l.en, l.ur].filter((x) => !!x).map((x) => nameHay(x!)), ...at.map((x) => x.words)].filter(Boolean).join(" ")}`, phrases: at.flatMap((x) => x.phrases) };
};
/** Words in any order, except that the letters and numbers of a block belong together. Each has to begin where a word begins. */
const unitsOf = (words: string[]) => (words.join(" ").match(/\d+(?: [a-z]\b(?: \d+)?)?|\S+/g) ?? []).map((w) => ` ${w}`);
/** Which words of the search are this phrase: all of it, or its beginning when that is where the typing has got to. */
const phraseIn = (q: string[], phrase: string[]): [number, number] | null => {
  for (let i = 0; i < q.length; i++) {
    let k = 0;
    while (k < phrase.length && i + k < q.length && q[i + k] === phrase[k]) k++;
    if (k < phrase.length && i + k === q.length - 1 && q[i + k]!.length > (k ? 0 : 3) && phrase[k]!.startsWith(q[i + k]!)) k++;
    if (k === phrase.length || (k && i + k === q.length && q[i]!.length > 1 && !COMMON.test(q.slice(i).join(" ")))) return [i, i + k];
  }
  return null;
};
/** Prepares a search once, to try on many listings. */
export const matcher = (query: string) => {
  const q = fold(query), all = wordsOf(q), words = all.length ? all : q ? [q] : [], units = unitsOf(words), joined = q.replaceAll(" ", "");
  /** Worked out once per phrase: the words left over for the listing itself, or null when the phrase was not typed. */
  const seen = new Map<string, string[] | null>();
  const leftOver = (phrase: string) => {
    let rest = seen.get(phrase);
    if (rest === undefined) {
      const hit = phraseIn(words, wordsOf(phrase));
      rest = hit ? unitsOf([...words.slice(0, hit[0]), ...words.slice(hit[1])]) : joined.length > 5 && !COMMON.test(q) && phrase.replaceAll(" ", "").startsWith(joined) ? [] : null;
      seen.set(phrase, rest);
    }
    return rest;
  };
  return (hay: Hay) => {
    if (!q || units.every((w) => hay.words.includes(w))) return true;
    if (hay.phrases.some((p) => leftOver(p)?.every((w) => hay.words.includes(w)))) return true;
    // Spaces left out, as in "gulshaneiqbal". It still has to begin where a word begins.
    if (!hay.words.replaceAll(" ", "").includes(joined)) return false;
    const there = hay.words.trim().split(" ");
    return there.some((_, i) => there.slice(i).join("").startsWith(joined));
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
  const words = wordsOf(fold(query));
  if (!words.some((w) => w.length > 3)) return () => false;
  const fits = (text: string) => {
    const there = text.trim().split(" ");
    return words.every((w) => there.some((h) => h.startsWith(w) || (w.length > 3 && (almost(w, h) || (h.length > w.length && almost(w, h.slice(0, w.length)))))));
  };
  return (hay: Hay) => fits(hay.words) || hay.phrases.some(fits);
};
/** True when the name itself has every word typed, whole: "gol masjid" is Gol Masjid before it is a mosque in Golimar. */
export const namedMatcher = (query: string) => {
  const words = wordsOf(fold(query));
  return (l: Listing) => { const own = fold([l.en, l.ur, ...(l.also ?? []).filter((x) => /Masjid/.test(x))].filter(Boolean).join(" ")).split(" "); return words.length > 0 && words.every((w) => own.includes(w)); };
};
export const matches = (hay: Hay, query: string) => matcher(query)(hay);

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
