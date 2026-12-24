import { allowedRange, dayStarts, type JamaatTimes, type JumuahSession, mergeTimes, type Slot } from "./times";

/** What was seen on a photographed times board: "5:45" as written, or "" where nothing could be read. */
export type BoardReading = Record<"fajr" | "dhuhr" | "asr" | "maghrib" | "isha", string> & { maghribAfterSunset: string; jumuah: { talk: string; jamaat: string }[] };

/** Boards do not write am or pm, so of the two times a clock face can mean we take the one that fits the prayer. */
function minutesFor(slot: Slot, text: string, range: [number, number]): number | null {
  const m = /^(\d{1,2})[:.](\d{2})$/.exec(text.trim());
  const h = Number(m?.[1]), min = Number(m?.[2]);
  if (!m || h > 23 || min > 59) return null;
  return (h > 12 ? [h] : [h % 12, (h % 12) + 12]).map((x) => x * 60 + min).find((x) => x >= range[0] && x <= range[1]) ?? null;
}
const clock = (min: number) => `${String(Math.floor(min / 60)).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;
/** Longest gap after sunset believed from a clock. A larger one is more likely a clock nobody has moved for weeks. */
const MAGHRIB_CLOCK_MAX = 10, MAGHRIB_SAID_MAX = 20;

/** Turns a reading into jamaat times. Anything that cannot belong to its prayer today is left out, not guessed at. */
export function timesFromBoard(r: BoardReading, now: Date): JamaatTimes {
  const s = dayStarts(now), out: JamaatTimes = {};
  for (const p of ["fajr", "dhuhr", "asr", "isha"] as const) {
    const at = minutesFor(p, r[p], allowedRange(p, s));
    if (at !== null) out[p] = clock(at);
  }
  // Maghrib moves daily, so it is kept as minutes after sunset even when the board shows a clock time.
  const after = /^\d{1,2}$/.test(r.maghribAfterSunset.trim()) ? Number(r.maghribAfterSunset) : null;
  const at = minutesFor("maghrib", r.maghrib, [s.maghrib - 2, s.maghrib + MAGHRIB_CLOCK_MAX]);
  if (after !== null && after <= MAGHRIB_SAID_MAX) out.maghrib = `+${after}`;
  else if (at !== null) out.maghrib = `+${Math.max(0, at - s.maghrib)}`;
  const jumuah: JumuahSession[] = [];
  for (const j of r.jumuah.slice(0, 4)) {
    const jamaat = minutesFor("jumuah", j.jamaat, allowedRange("jumuah", s));
    if (jamaat === null) continue;
    const talk = minutesFor("jumuah", j.talk, [11 * 60, jamaat]);
    jumuah.push({ jamaat: clock(jamaat), ...(talk === null ? {} : { talk: clock(talk) }) });
  }
  if (jumuah.length) out.jumuah = jumuah;
  return out;
}

/** A board's Maghrib time that does not fit today's sunset, as "18:05". The photo, or the board itself, may be months old. */
export function oddMaghrib(r: BoardReading, now: Date): string | null {
  const at = minutesFor("maghrib", r.maghrib, [16 * 60, 21 * 60]);
  return at === null || timesFromBoard({ ...r, maghribAfterSunset: "" }, now).maghrib ? null : clock(at);
}

/** Puts a reading into the times already there. A photo that shows fewer Jumuahs than are listed does not remove any. */
export function mergeBoard(current: JamaatTimes, read: JamaatTimes): JamaatTimes {
  const { jumuah, ...rest } = read, listed = current.jumuah ?? [];
  if (!jumuah || jumuah.length < listed.length) return mergeTimes(current, rest);
  return mergeTimes(current, { ...rest, jumuah: jumuah.map((j) => ({ ...(j.talk ? {} : listed.find((l) => l.jamaat === j.jamaat)), ...j })) });
}
