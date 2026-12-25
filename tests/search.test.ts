import { describe, expect, it } from "vitest";
import { haystack, matches, mayHaveChanged, namedMatcher, nearMatcher, toListing, type Listing } from "@/lib/listing";
import { mentionsSect, normalizePhone, changesSchema, onlyChanged, timesPatch } from "@/lib/mosque-fields";
import { alsoKnownAs, placeOf } from "@/lib/places";
import { placeText } from "@/lib/urdu-places";
import { en } from "@/i18n/en";
import { ur } from "@/i18n/ur";
import seed from "../data/seed/mosques.json";

const l = (en: string, area = "", ur?: string): Listing => ({ slug: "x", en, area, ur, lat: 0, lng: 0 });
describe("search", () => {
  it.each([
    ["madinah mosque", l("Madina Masjid")], ["gulshan e iqbal", l("X", "Gulshan-e-Iqbal Block 5")], ["gulshaneiqbal", l("X", "Gulshan-e-Iqbal")], ["gulistanejauhar", l("X", "Gulistan-e-Johar")], ["gulistan e jauh", l("X", "Gulistan-e-Johar")],
    ["block a s.m.c.h.s.", l("X", "SMCHS Block A")], ["masjid e t", l("Tooba Masjid")], ["گلشن اقبال بلاک ۱۳", l("X", "Gulshan-e-Iqbal Block 13 D 2")],
    ...["5-C/4", "5C4", "north karachi sector 5 c 4"].map((q): [string, Listing] => [q, l("X", "New Karachi Sector 5C4")]), ["gulshan 13-D/2", l("X", "Gulshan-e-Iqbal Block 13D 2")],
    ["jamia noorani", l("Jama Masjid Noorani")], ["masjid e tooba", l("Tooba Masjid")], ["nurani", l("Noorani Masjid")], ["مدینہ", l("Madina", "", "مسجد مدینہ")], ["", l("Any")],
  ])("%s", (q, m) => expect(matches(haystack(m), q)).toBe(true));
  it("does not match everything", () => {
    expect(matches(haystack(l("Bilal Masjid", "Korangi")), "clifton")).toBe(false);
    expect(matches(haystack(l("Masjid Hafiz Qari Ali")), "zzzzqqq")).toBe(false);
    expect(matches(haystack(l("Bilal Masjid", "Korangi")), "bilal clifton")).toBe(false);
  });
});
describe("Karachi's own names for places", () => {
  const at = (lat: number, lng: number): Listing => { const p = placeOf(lat, lng); return { ...l("Some Masjid"), lat, lng, area: p.area ?? undefined, town: p.town ?? undefined, also: alsoKnownAs(lat, lng, p.area) }; };
  it.each([
    [24.866, 67.0573, ["PECHS", "P.E.C.H.S.", "p e c h s", "pakistan employees", "پی ای سی ایچ ایس"]],
    [24.8433, 67.0541, ["DHA", "Defence", "defense", "DHA Phase 2", "defence phase 2", "ڈیفنس", "gol masjid", "گول مسجد"]],
    [24.9317, 67.0739, ["FB Area", "F.B. Area", "federal b area", "ایف بی ایریا", "فیڈرل بی ایریا"]],
    [24.8508, 67.0036, ["I.I. Chundrigar", "II Chundrigar Road"]],
    [24.921, 67.129, ["Johar", "Jauhar", "gulistan e jauhar", "گلستان جوہر"]],
    [24.937, 67.0765, ["Water Pump"]],
    [24.918, 67.097, ["Rashid Minhas Road", "rashid minhas rd", "NIPA"]],
    [24.8635, 67.0755, ["Shahrah-e-Faisal", "shara faisal", "shahrahefaisal", "drigh road", "شارع فیصل", "shahrah e fai"]],
    [24.9651, 67.067, ["Nagan Chowrangi", "ناگن چورنگی"]],
  ])("%d, %d", (lat, lng, asked) => { const hay = haystack(at(lat, lng)); for (const q of asked) expect(matches(hay, q), `${q} in ${JSON.stringify(hay)}`).toBe(true); });
  it("does not stretch a name over the rest of the city", () => {
    expect(matches(haystack(at(24.8138, 67.0299)), "PECHS")).toBe(false);
    expect(matches(haystack(at(24.8138, 67.0299)), "gol masjid")).toBe(false);
  });
  it("takes the name of a road as a whole, not as loose words", () => {
    const beside = (...also: string[]) => haystack({ ...l("Aisha Masjid", "PECHS Block 6"), town: "Jamshed", also });
    for (const q of ["ali masjid", "mohammad ali masjid", "jinnah masjid", "jamshed road"]) expect(matches(beside("M.A. Jinnah Road"), q), q).toBe(false);
    for (const q of ["shah faisal", "شاہ فیصل", "shahrah e pakistan"]) expect(matches(beside("Shahrah-e-Faisal"), q), q).toBe(false);
    for (const q of ["jinnah road", "mohammad ali jinnah road", "aisha masjid ma jinnah road", "pechs jinnah rd"]) expect(matches(beside("M.A. Jinnah Road"), q), q).toBe(true);
  });
  it("puts the mosque of that name before a neighbourhood that only begins like it", () => {
    const own = namedMatcher("Gol Masjid");
    expect(own({ ...l("Tooba Masjid"), also: ["Gol Masjid"] })).toBe(true);
    expect(own(l("Bilal Masjid", "Golimar"))).toBe(false);
    expect(namedMatcher("dha")({ ...l("Noorani Masjid", "Gizri"), also: ["DHA"] })).toBe(false);
  });
  it("forgives one wrong letter in a longer word, and no more", () => {
    const hay = haystack(l("Bilal Masjid", "Bahadurabad"));
    for (const q of ["bahadarabad", "bahadurabd", "bahaduarbad", "bilaal bahdurabad"]) expect(nearMatcher(q)(hay), q).toBe(true);
    expect(nearMatcher("masjid e toba")(haystack(l("Tooba Masjid")))).toBe(true);
    for (const q of ["clifton", "zzzzqqq", "xy", "bilal clifton"]) expect(nearMatcher(q)(hay), q).toBe(false);
  });
  it("shows places in the reader's language, once", () => {
    expect(placeText("ur", "FB Area Block 14", "Gulberg")).toBe("ایف بی ایریا بلاک 14، گلبرگ");
    expect(placeText("en", "Lyari", "Lyari")).toBe("Lyari");
    expect(placeText("ur", "Lalazar", null)).toBe("Lalazar");
  });
});
describe("fields", () => {
  it.each([["0300 1234567", "+923001234567"], ["+92 300-1234567", "+923001234567"], ["3001234567", "+923001234567"], ["00923001234567", "+923001234567"], ["021 34567890", "+922134567890"], ["12345", null], ["+14155550123", null]])("phone %s", (a, b) => expect(normalizePhone(a)).toBe(b));
  it("spots sect labels without tripping on ordinary words", () => {
    expect(mentionsSect("Deobandi masjid")).toBe(true); expect(mentionsSect("اہلحدیث")).toBe(true); expect(mentionsSect("Parking behind the gate, Shiraz Lane")).toBe(false);
  });
  it("only takes safe web links", () => {
    expect(changesSchema.parse({ website: "facebook.com/x" }).website).toBe("https://facebook.com/x");
    for (const bad of ["javascript:alert(1)", "data:text/html,x", "https://a:b@evil.com"]) expect(changesSchema.safeParse({ website: bad }).success, bad).toBe(false);
  });
  it("refuses fields that are not a visitor's to change", () => {
    for (const k of ["isVerified", "status", "slug", "vouchedBy"]) expect(changesSchema.safeParse({ [k]: true }).success, k).toBe(false);
  });
  it("lets a filled box be emptied, and checks the result again", () => {
    const once = changesSchema.parse({ notes: " ", phone: "", website: "", nameUr: "", address: "" });
    expect(once).toEqual({ notes: null, phone: null, website: null, nameUr: null, address: null });
    expect(changesSchema.parse(once)).toEqual(once);
  });
  it("sends only the prayers somebody changed", () => {
    const was = { fajr: "06:30", isha: "20:00", jumuah: [{ jamaat: "13:30" }] };
    const patch = timesPatch(was, { fajr: "06:15", jumuah: [{ jamaat: "13:30" }] });
    expect(patch).toEqual({ fajr: "06:15", isha: null });
    expect(changesSchema.parse({ times: patch }).times).toEqual(patch);
    expect(onlyChanged({ times: { fajr: "06:15" } }, { times: patch })).toEqual({});
  });
  it("strips direction-override characters from names", () => expect(changesSchema.parse({ nameEn: "\u202eMadina\u0007 Masjid " }).nameEn).toBe("Madina Masjid"));
});
describe("places and data", () => {
  it("knows where a pin is", () => {
    expect(placeOf(24.8138, 67.0299).town).toBe("Saddar"); // Clifton
    expect(placeOf(25.39, 68.35).town).toBeNull(); // Hyderabad
  });
  it("seed listings are complete, unique and inside Karachi", () => {
    expect(seed.mosques.length).toBeGreaterThan(2500);
    expect(new Set(seed.mosques.map((m) => m.slug)).size).toBe(seed.mosques.length);
    expect(seed.mosques.filter((m) => !(m.nameEn || m.nameUr) || m.lat < 24.6 || m.lat > 25.7 || m.lng < 66.6 || m.lng > 67.7)).toEqual([]);
    expect(JSON.stringify(seed)).not.toMatch(/03\d{9}|phone|denomination/);
  });
  const base = { slug: "a", nameEn: "A", nameUr: null, latitude: 1, longitude: 2, area: null, town: null, times: {}, holdsJumuah: null, womensSpace: false, parking: null, wheelchair: null, isVerified: false, timesDates: {}, timesUpdatedAt: null, timesConfirmedAt: null };
  it("marks a card whose times are old or from the other side of Ramadan", () => {
    const now = new Date("2026-12-24T10:00:00Z"), day = (d: string) => new Date(`${d}T08:00:00Z`);
    const m = { ...base, times: { fajr: "06:30", isha: "20:00" }, timesUpdatedAt: day("2026-12-20"), timesDates: { isha: "2026-12-20T08:00:00Z", fajr: "2026-11-01T08:00:00Z" } };
    expect(toListing(m).asOf).toBe("2026-11-01");
    expect(mayHaveChanged(toListing(m), now)).toBe(true);
    const fresh = { ...m, timesDates: {} };
    expect(mayHaveChanged(toListing(fresh), now)).toBe(false);
    expect(mayHaveChanged(toListing(fresh, day("2026-12-22")), now)).toBe(true);
  });
  it("sends no unknown values to the browser", () => {
    const x = toListing(base);
    expect(JSON.parse(JSON.stringify(x))).toEqual({ slug: "a", en: "A", lat: 1, lng: 2, women: false });
  });
});
describe("translations", () => {
  it("keep the same placeholders", () => {
    const vars = (s: string) => [...s.matchAll(/\{\w+\}/g)].map((m) => m[0]).sort();
    for (const k of Object.keys(en) as (keyof typeof en)[]) expect(vars(ur[k]), k).toEqual(vars(en[k]));
  });
});
