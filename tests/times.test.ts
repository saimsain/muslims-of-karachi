import { describe, expect, it } from "vitest";
import { cityNow, clock12, dayStarts, daysSince, karachiMoment, mergeTimes, nextJamaat, outOfSeason, stillToCome, timeProblems, toClock } from "@/lib/times";
import { reach, travel } from "@/lib/listing";

const at = (s: string) => new Date(`${s}+05:00`);
const THU = "2026-12-24", FRI = "2026-12-25";
const near = (got: number, want: string, within = 3) => {
  const [h, m] = want.split(":").map(Number);
  expect(Math.abs(got - (h! * 60 + m!)), `${toClock(got)} should be about ${want}`).toBeLessThanOrEqual(within);
};

describe("when prayers begin", () => {
  it("puts Karachi sunrise, noon and sunset where the sun is", () => {
    // Independent check: NOAA solar equations for 24.86N 67.00E.
    const noaa = (iso: string) => {
      const d = at(`${iso}T12:00:00`), r = Math.PI / 180;
      const T = (d.getTime() / 86400000 + 2440587.5 - 2451545) / 36525;
      const L = (280.46646 + 36000.76983 * T) % 360, M = 357.52911 + 35999.05029 * T, e = 0.016708634;
      const C = 1.914602 * Math.sin(M * r) + 0.019993 * Math.sin(2 * M * r);
      const eps = 23.4393 * r, lam = (L + C - 0.00569) * r, dec = Math.asin(Math.sin(eps) * Math.sin(lam)), y = Math.tan(eps / 2) ** 2;
      const eot = (4 / r) * (y * Math.sin(2 * L * r) - 2 * e * Math.sin(M * r) + 4 * e * y * Math.sin(M * r) * Math.cos(2 * L * r) - 0.5 * y * y * Math.sin(4 * L * r) - 1.25 * e * e * Math.sin(2 * M * r));
      const ha = Math.acos(Math.cos(90.833 * r) / (Math.cos(24.8607 * r) * Math.cos(dec)) - Math.tan(24.8607 * r) * Math.tan(dec)) / r;
      const noon = 720 - 4 * 67.0011 - eot + 300;
      return { rise: noon - ha * 4, noon, set: noon + ha * 4 };
    };
    for (const day of ["2026-12-24", "2026-03-21", "2026-06-21", "2026-09-10"]) {
      const s = dayStarts(at(`${day}T09:00:00`)), n = noaa(day);
      near(s.sunrise, toClock(n.rise)); near(s.dhuhr, toClock(n.noon)); near(s.maghrib, toClock(n.set));
      expect(s.fajr).toBeLessThan(s.sunrise); expect(s.asr).toBeLessThan(s.asrHanafi); expect(s.isha).toBeGreaterThan(s.maghrib);
    }
  });
  it("uses the Karachi calendar day, not the device's or UTC's", () => {
    const lateEvening = new Date("2026-12-24T20:30:00Z"); // 1:30 am on the 25th in Karachi
    expect(karachiMoment(lateEvening)).toMatchObject({ d: 25, weekday: 5, minutes: 90 });
  });
});

describe("next jamaat", () => {
  const times = { fajr: "06:30", dhuhr: "13:30", asr: "16:30", maghrib: "+3", isha: "20:00" };
  it("gives today's next time, then tomorrow's Fajr after Isha", () => {
    expect(nextJamaat(times, null, at(`${THU}T13:00:00`))).toMatchObject({ slot: "dhuhr", at: 810, inMinutes: 30, tomorrow: false });
    expect(nextJamaat(times, null, at(`${THU}T13:31:00`))).toMatchObject({ slot: "asr" });
    expect(nextJamaat(times, null, at(`${THU}T20:01:00`))).toMatchObject({ slot: "fajr", tomorrow: true, inMinutes: 629 });
  });
  it("moves Maghrib with the sunset", () => {
    const n = nextJamaat(times, null, at(`${THU}T17:00:00`));
    expect(n.slot).toBe("maghrib");
    expect(n.at).toBe(dayStarts(at(`${THU}T17:00:00`)).maghrib + 3);
  });
  it("never shows the Zuhr time on a Friday unless the mosque holds no Jumuah", () => {
    const now = at(`${FRI}T13:00:00`);
    expect(nextJamaat(times, null, now)).toMatchObject({ slot: "jumuah", at: null });
    expect(nextJamaat(times, false, now)).toMatchObject({ slot: "dhuhr", at: 810 });
    const two = { ...times, jumuah: [{ jamaat: "14:00" }, { jamaat: "13:15", talk: "12:45" }] };
    expect(nextJamaat(two, true, now)).toMatchObject({ slot: "jumuah", at: 795 });
    expect(nextJamaat(two, true, at(`${FRI}T13:20:00`))).toMatchObject({ slot: "jumuah", at: 840 });
  });
  it("says a time is unknown instead of skipping to a later prayer", () => {
    expect(nextJamaat({ isha: "20:00" }, null, at(`${THU}T13:00:00`))).toMatchObject({ slot: "dhuhr", at: null });
  });
  it("does not send anyone to a winter Fajr after a summer sunrise", () => {
    const june = at("2026-06-18T04:00:00"); // a Thursday
    expect(nextJamaat({ fajr: "06:30" }, null, june)).toMatchObject({ slot: "fajr", at: null });
    expect(nextJamaat({ fajr: "06:30", isha: "21:30" }, null, at("2026-06-18T23:00:00"))).toMatchObject({ slot: "fajr", at: null, tomorrow: true });
    expect(outOfSeason({ fajr: "06:30" }, june)).toBe(true);
    expect(outOfSeason({ fajr: "06:30" }, at(`${THU}T04:00:00`))).toBe(false);
  });
  it("counts days by the Karachi calendar", () => {
    expect(daysSince(at(`${THU}T23:00:00`), at(`${FRI}T01:00:00`))).toBe(1);
    expect(daysSince(at(`${FRI}T01:00:00`), at(`${FRI}T23:00:00`))).toBe(0);
  });
  it("merges a change into newer times", () => {
    expect(mergeTimes({ fajr: "06:00", isha: "20:00", asr: "16:30" }, { isha: null, fajr: "06:15" })).toEqual({ fajr: "06:15", asr: "16:30" });
  });
  it("names the prayer the city is in", () => {
    expect(cityNow(at(`${THU}T03:00:00`))).toMatchObject({ slot: "fajr", begun: false });
    expect(cityNow(at(`${THU}T14:00:00`))).toMatchObject({ slot: "dhuhr", begun: true });
    expect(cityNow(at(`${FRI}T14:00:00`))).toMatchObject({ slot: "jumuah", begun: true });
  });
});

describe("checking submitted times", () => {
  const now = at(`${THU}T10:00:00`);
  it("accepts real ones, including prayers joined together", () => {
    expect(timeProblems({ fajr: "06:30", dhuhr: "13:30", asr: "16:30", maghrib: "+5", isha: "20:15", jumuah: [{ talk: "13:00", jamaat: "13:45" }] }, now)).toEqual([]);
    expect(timeProblems({ asr: "13:15", isha: "18:15" }, now)).toEqual([]);
  });
  it("catches am/pm slips and nonsense", () => {
    expect(timeProblems({ fajr: "18:30", dhuhr: "01:30", isha: "08:15", maghrib: "+90", jumuah: [{ talk: "14:00", jamaat: "13:30" }] }, now)).toEqual(["fajr", "dhuhr", "maghrib", "isha", "jumuah"]);
  });
  it("writes 12-hour times", () => {
    expect(clock12(0)).toEqual({ text: "12:00", pm: false }); expect(clock12(765)).toEqual({ text: "12:45", pm: true });
  });
});
describe("catching the next jamaat", () => {
  const times = { fajr: "06:30", dhuhr: "13:30", asr: "16:30", maghrib: "+3", isha: "20:00", jumuah: [{ talk: "13:00", jamaat: "13:30" }, { jamaat: "14:15" }] };
  const mosque = { times };
  it("lists what is left of the day, with every Jumuah on a Friday", () => {
    expect(stillToCome(times, true, at(`${FRI}T13:31:00`)).map((x) => x.slot)).toEqual(["jumuah", "asr", "maghrib", "isha"]);
    expect(stillToCome(times, null, at(`${THU}T13:00:00`))[0]).toMatchObject({ slot: "dhuhr", at: 810, inMinutes: 30 });
    expect(stillToCome(times, false, at(`${FRI}T13:00:00`))[0]!.slot).toBe("dhuhr");
    expect(stillToCome({ fajr: "03:00" }, null, at(`${THU}T01:00:00`))).toEqual([]); // Cannot be right in December.
  });
  it("walks when it is near and rides when it is not", () => {
    expect(travel(300)).toEqual({ minutes: 5, walk: true });
    expect(travel(5000)).toEqual({ minutes: 25, walk: false });
    // Going farther never takes less time, or a near mosque is called too late while one behind it is not.
    const all = Array.from({ length: 400 }, (_, i) => travel(i * 25).minutes);
    expect(all).toEqual([...all].sort((a, b) => a - b));
  });
  it("says whether there is time to spare", () => {
    expect(reach(mosque, 300, at(`${THU}T13:00:00`))).toMatchObject({ slot: "dhuhr", easy: true, minutes: 5 });
    expect(reach(mosque, 300, at(`${THU}T13:22:00`))).toMatchObject({ slot: "dhuhr", easy: false });
    expect(reach(mosque, 5000, at(`${THU}T13:22:00`))).toBeNull(); // Zuhr is out of reach and Asr is hours away.
  });
  it("offers the second Jumuah when the first is out of reach, and gives the talk apart from the jamaat", () => {
    expect(reach(mosque, 300, at(`${FRI}T12:40:00`))).toMatchObject({ slot: "jumuah", at: 810, talk: 780 });
    expect(reach(mosque, 5000, at(`${FRI}T13:20:00`))).toMatchObject({ slot: "jumuah", at: 855, minutes: 25 });
  });
  it("is silent about a mosque whose times nobody has given", () => expect(reach({}, 100, at(`${THU}T13:00:00`))).toBeNull());
});
