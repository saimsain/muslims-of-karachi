import { daysSince, type JamaatTimes, karachiDay, type Slot, STALE_DAYS, timesAge } from "./times";

/** One mosque in the list the browser downloads. Unknown values are left out to keep it small, and the slug is its key: random ids do not compress. */
export type Listing = {
  slug: string; en?: string; ur?: string; lat: number; lng: number; area?: string; town?: string;
  times?: JamaatTimes; jumuah?: boolean; women?: boolean; parking?: boolean; wheelchair?: boolean; verified?: true;
  /** The day the oldest of its times was last set or confirmed. */
  asOf?: string;
  /** Its times are from the other side of the start or end of Ramadan. */
  before?: true;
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
    .replace(/\b(mosque|masjid|masjad)\b/g, "masjid").replace(/\bjam(ia|i|e|ey)\b/g, "jama")
    .replace(/[^a-z0-9\u0600-\u06ff]+/g, " ").replace(/ee/g, "i").replace(/oo/g, "u").replace(/([a-z])\1+/g, "$1").replace(/ah\b/g, "a").replace(/ph/g, "f")
    .replace(/\s+/g, " ").trim();
export const haystack = (l: Listing) => ` ${fold([l.en, l.ur, l.area, l.town].filter(Boolean).join(" "))}`;
/** Prepares a search once, to try on many listings. */
export const matcher = (query: string) => {
  const q = fold(query), parts = q.split(" ").map((w) => ` ${w}`), joined = q.replaceAll(" ", "");
  return (hay: string) => {
    if (!q || parts.every((w) => hay.includes(w))) return true;
    // Spaces left out, as in "gulshaneiqbal". It still has to begin where a word begins.
    if (!hay.replaceAll(" ", "").includes(joined)) return false;
    const words = hay.trim().split(" ");
    return words.some((_, i) => words.slice(i).join("").startsWith(joined));
  };
};
export const matches = (hay: string, query: string) => matcher(query)(hay);

export type Point = { lat: number; lng: number };
export const metresBetween = (a: Point, b: Point) => {
  const r = Math.PI / 180;
  const x = (b.lng - a.lng) * r * Math.cos(((a.lat + b.lat) / 2) * r);
  return Math.hypot(x, (b.lat - a.lat) * r) * 6_371_000;
};
export const directionsUrl = (p: Point) => `https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lng}`;
