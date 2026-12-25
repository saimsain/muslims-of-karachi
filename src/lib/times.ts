import { CalculationMethod, Coordinates, Madhab, PrayerTimes } from "adhan";

export const PRAYERS = ["fajr", "dhuhr", "asr", "maghrib", "isha"] as const;
export type Prayer = (typeof PRAYERS)[number];
export type Slot = Prayer | "jumuah";
export type JumuahSession = { talk?: string; jamaat: string };
/**
 * Jamaat (congregation) times as the mosque announces them: "HH:MM", 24-hour, Karachi time.
 * Maghrib may instead be "+N", meaning N minutes after sunset, because it moves every day.
 */
export type JamaatTimes = Partial<Record<Prayer, string>> & { jumuah?: JumuahSession[] };
/** A change to some of the times: only the prayers named are touched, and null removes one. */
export type TimesPatch = { [K in keyof JamaatTimes]?: JamaatTimes[K] | null };
export const SLOTS: readonly Slot[] = [...PRAYERS, "jumuah"];
export const mergeTimes = (current: JamaatTimes, patch: TimesPatch): JamaatTimes =>
  Object.fromEntries(Object.entries({ ...current, ...patch }).filter(([, v]) => v !== null && v !== undefined && v.length > 0));

export const KARACHI = { lat: 24.8607, lng: 67.0011 };
// Pakistan is UTC+5 all year and has no daylight saving.
const OFFSET_MIN = 300;
const DAY = 86_400_000;

/** A calendar day in Karachi plus minutes since midnight there, whatever the device's own timezone. */
export type LocalMoment = { y: number; m: number; d: number; weekday: number; minutes: number };
export function karachiMoment(now: Date): LocalMoment {
  const k = new Date(now.getTime() + OFFSET_MIN * 60_000);
  return {
    y: k.getUTCFullYear(), m: k.getUTCMonth(), d: k.getUTCDate(), weekday: k.getUTCDay(),
    minutes: k.getUTCHours() * 60 + k.getUTCMinutes() + k.getUTCSeconds() / 60,
  };
}
export const karachiDay = (now: Date) => new Date(now.getTime() + OFFSET_MIN * 60_000).toISOString().slice(0, 10);

const toMinutes = (date: Date, day: LocalMoment) =>
  Math.round((date.getTime() + OFFSET_MIN * 60_000 - Date.UTC(day.y, day.m, day.d)) / 60_000);

/** When each prayer begins today, in minutes since midnight. Not the jamaat time. */
export type DayStarts = Record<Prayer, number> & { sunrise: number; asrHanafi: number };
/** The last few days worked out: a list asks for the same day once per row. */
const worked = new Map<string, DayStarts>();
export function dayStarts(now: Date, at: { lat: number; lng: number } = KARACHI): DayStarts {
  const day = karachiMoment(now), key = `${day.y}-${day.m}-${day.d},${at.lat},${at.lng}`;
  const kept = worked.get(key);
  if (kept) return kept;
  const coords = new Coordinates(at.lat, at.lng);
  // adhan reads the local calendar fields of the Date it is given.
  const calendarDay = new Date(day.y, day.m, day.d, 12);
  const compute = (madhab: (typeof Madhab)[keyof typeof Madhab]) => {
    const params = CalculationMethod.Karachi();
    params.madhab = madhab;
    return new PrayerTimes(coords, calendarDay, params);
  };
  const shafi = compute(Madhab.Shafi);
  const min = (x: Date) => toMinutes(x, day);
  const starts: DayStarts = {
    fajr: min(shafi.fajr), sunrise: min(shafi.sunrise), dhuhr: min(shafi.dhuhr), asr: min(shafi.asr),
    asrHanafi: min(compute(Madhab.Hanafi).asr), maghrib: min(shafi.maghrib), isha: min(shafi.isha),
  };
  if (worked.size > 20) worked.clear();
  worked.set(key, starts);
  return starts;
}

const CLOCK = /^([01]\d|2[0-3]):([0-5]\d)$/;
export const parseClock = (s: string): number | null => {
  const m = CLOCK.exec(s);
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
};
export const parseOffset = (s: string): number | null => (/^\+\d{1,2}$/.test(s) ? Number(s.slice(1)) : null);
export const toClock = (min: number) => `${String(Math.floor(min / 60)).padStart(2, "0")}:${String(Math.floor(min % 60)).padStart(2, "0")}`;

/** Minutes since midnight for a stored value on the given day. */
export const resolveTime = (value: string, starts: DayStarts): number | null => {
  const offset = parseOffset(value);
  return offset === null ? parseClock(value) : starts.maghrib + offset;
};

/** "5:45" plus am/pm, the way times are written on boards in Karachi. */
export function clock12(min: number): { text: string; pm: boolean } {
  const m = ((Math.round(min) % 1440) + 1440) % 1440;
  const h = Math.floor(m / 60);
  return { text: `${h % 12 || 12}:${String(m % 60).padStart(2, "0")}`, pm: h >= 12 };
}

/**
 * The range a jamaat time can fall in today. Deliberately wide: some mosques join Asr to Zuhr and Isha
 * to Maghrib. It exists to catch am/pm slips and nonsense, not to judge practice.
 */
export function allowedRange(slot: Slot, s: DayStarts): [number, number] {
  switch (slot) {
    case "fajr": return [s.fajr, s.sunrise];
    case "dhuhr": return [s.dhuhr - 5, s.asrHanafi];
    case "asr": return [s.dhuhr, s.maghrib];
    case "maghrib": return [s.maghrib - 2, s.maghrib + 60];
    case "isha": return [s.maghrib, 1439];
    case "jumuah": return [12 * 60, 15 * 60 + 45];
  }
}

/** A set time drifts out of season: a 6:30 Fajr that is right in December falls after sunrise in June. */
const DRIFT_MIN = 10;
const inSeason = (slot: Slot, min: number, s: DayStarts) => {
  const [from, to] = allowedRange(slot, s);
  return min >= from - DRIFT_MIN && min <= to + DRIFT_MIN;
};
/** True when a time that was fine once cannot be right for today. */
export const outOfSeason = (times: JamaatTimes, now: Date) => {
  const s = dayStarts(now);
  return PRAYERS.some((p) => { const min = times[p] ? resolveTime(times[p], s) : null; return min !== null && !inSeason(p, min, s); });
};

export function timeProblems(times: JamaatTimes, now: Date): Slot[] {
  const starts = dayStarts(now);
  const bad: Slot[] = [];
  const check = (slot: Slot, value: string) => {
    const min = slot === "maghrib" ? resolveTime(value, starts) : parseClock(value);
    const [from, to] = allowedRange(slot, starts);
    if (min === null || min < from || min > to) bad.push(slot);
  };
  for (const p of PRAYERS) if (times[p] !== undefined) check(p, times[p]);
  for (const j of times.jumuah ?? []) {
    check("jumuah", j.jamaat);
    if (j.talk) {
      const talk = parseClock(j.talk), jamaat = parseClock(j.jamaat);
      if (talk === null || jamaat === null || talk > jamaat || talk < 11 * 60) bad.push("jumuah");
    }
  }
  return [...new Set(bad)];
}

export const hasTimes = (t: JamaatTimes) => PRAYERS.some((p) => t[p]) || !!t.jumuah?.length;

type Dated = { times: JamaatTimes; timesDates: Partial<Record<Slot, string>>; timesUpdatedAt: Date | null; timesConfirmedAt: Date | null };
/** When the oldest and the newest of the known times were last set or confirmed. */
export function timesAge(m: Dated): { oldest: Date; newest: Date } | null {
  const other = m.timesConfirmedAt ?? m.timesUpdatedAt;
  const all = SLOTS.filter((s) => m.times[s]?.length).map((s) => (m.timesDates[s] ? new Date(m.timesDates[s]) : other)).filter((d): d is Date => !!d).map(Number);
  return all.length ? { oldest: new Date(Math.min(...all)), newest: new Date(Math.max(...all)) } : null;
}

export type NextJamaat = {
  slot: Slot;
  /** Minutes since midnight of the day it falls on; null when this mosque's time is not known. */
  at: number | null;
  inMinutes: number | null;
  tomorrow: boolean;
};

/**
 * The next jamaat at one mosque. The prayer is chosen first, then its time: if the mosque's time for that
 * prayer is unknown we say so, rather than skipping ahead to a later prayer that happens to be known.
 * A stored time that cannot be right at this time of year counts as unknown.
 */
export function nextJamaat(times: JamaatTimes, holdsJumuah: boolean | null, now: Date): NextJamaat {
  const day = karachiMoment(now);
  const today = dayStarts(now);
  const friday = day.weekday === 5;
  const ends: Record<Prayer, number> = {
    fajr: today.sunrise, dhuhr: today.asr, asr: today.maghrib, maghrib: today.isha, isha: 1440,
  };
  for (const p of PRAYERS) {
    const jumuah = p === "dhuhr" && friday && holdsJumuah !== false;
    const slot: Slot = jumuah ? "jumuah" : p;
    const known = (jumuah ? (times.jumuah ?? []).map((j) => parseClock(j.jamaat)) : [times[p] ? resolveTime(times[p], today) : null])
      .filter((x): x is number => x !== null && inSeason(slot, x, today)).sort((a, b) => a - b);
    if (known.length) {
      const next = known.find((x) => x >= Math.floor(day.minutes));
      if (next !== undefined) return { slot, at: next, inMinutes: Math.max(0, next - Math.floor(day.minutes)), tomorrow: false };
    } else if (day.minutes < ends[p]) return { slot, at: null, inMinutes: null, tomorrow: false };
  }
  const tomorrow = dayStarts(new Date(now.getTime() + DAY));
  const set = times.fajr ? resolveTime(times.fajr, tomorrow) : null;
  const fajr = set !== null && inSeason("fajr", set, tomorrow) ? set : null;
  return { slot: "fajr", at: fajr, inMinutes: fajr === null ? null : fajr + 1440 - Math.floor(day.minutes), tomorrow: true };
}

/** Every jamaat still to come today at one mosque, soonest first. Several Jumuahs count separately. */
export function stillToCome(times: JamaatTimes, holdsJumuah: boolean | null, now: Date): { slot: Slot; at: number; inMinutes: number; talk?: number }[] {
  const day = karachiMoment(now), today = dayStarts(now), from = Math.floor(day.minutes);
  const jumuah = day.weekday === 5 && holdsJumuah !== false;
  return PRAYERS.flatMap((p): { slot: Slot; at: number | null; talk?: number }[] => {
    if (p === "dhuhr" && jumuah) return (times.jumuah ?? []).map((j) => ({ slot: "jumuah" as const, at: parseClock(j.jamaat), talk: (j.talk && parseClock(j.talk)) || undefined }));
    return times[p] ? [{ slot: p, at: resolveTime(times[p], today) }] : [];
  }).filter((x): x is { slot: Slot; at: number; talk?: number } => x.at !== null && x.at >= from && inSeason(x.slot, x.at, today))
    .sort((a, b) => a.at - b.at).map((x) => ({ ...x, inMinutes: x.at - from }));
}

/** The prayer the whole city is in or waiting for, for the home page heading. */
export function cityNow(now: Date): { slot: Slot; startsAt: number; begun: boolean; tomorrow: boolean } {
  const n = nextJamaat({}, true, now);
  const starts = dayStarts(n.tomorrow ? new Date(now.getTime() + DAY) : now);
  const startsAt = n.slot === "jumuah" ? starts.dhuhr : starts[n.slot];
  return { slot: n.slot, startsAt, begun: !n.tomorrow && karachiMoment(now).minutes >= startsAt, tomorrow: n.tomorrow };
}

export const STALE_DAYS = 30;
/** Whole calendar days in Karachi, so 11 pm last night is yesterday. */
export const daysSince = (from: Date | string, now: Date) =>
  Math.max(0, (Date.parse(karachiDay(now)) - Date.parse(karachiDay(new Date(from)))) / DAY);
