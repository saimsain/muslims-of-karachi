import { describe, expect, it } from "vitest";
import { haystack, matches, mayHaveChanged, toListing, type Listing } from "@/lib/listing";
import { mentionsSect, normalizePhone, changesSchema, onlyChanged, timesPatch } from "@/lib/mosque-fields";
import { placeOf } from "@/lib/places";
import { en } from "@/i18n/en";
import { ur } from "@/i18n/ur";
import seed from "../data/seed/mosques.json";

const l = (en: string, area = "", ur?: string): Listing => ({ slug: "x", en, area, ur, lat: 0, lng: 0 });
describe("search", () => {
  it.each([
    ["madinah mosque", l("Madina Masjid")], ["gulshan e iqbal", l("X", "Gulshan-e-Iqbal Block 5")], ["gulshaneiqbal", l("X", "Gulshan-e-Iqbal")],
    ["jamia noorani", l("Jama Masjid Noorani")], ["nurani", l("Noorani Masjid")], ["مدینہ", l("Madina", "", "مسجد مدینہ")], ["", l("Any")],
  ])("%s", (q, m) => expect(matches(haystack(m), q)).toBe(true));
  it("does not match everything", () => {
    expect(matches(haystack(l("Bilal Masjid", "Korangi")), "clifton")).toBe(false);
    expect(matches(haystack(l("Masjid Hafiz Qari Ali")), "zzzzqqq")).toBe(false);
    expect(matches(haystack(l("Bilal Masjid", "Korangi")), "bilal clifton")).toBe(false);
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
