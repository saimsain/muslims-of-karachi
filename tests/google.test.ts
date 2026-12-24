import { and, eq } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Db } from "@/db/connect";
import { claims, googleChecks, googlePlaces, history, mosques, suggestions } from "@/db/schema";
import { alike, type GooglePlace, mosqueFrom, splitName } from "@/lib/google-names";
import { fetchRun, lastCheck, type Run, takeIn } from "@/server/google-check";
import * as m from "@/server/mosques";
import { addMosque, addUser, CLAIM, load, testDb } from "./helpers";

const place = (placeId: string, title: string, latitude = 24.93, longitude = 67.1, over: Partial<GooglePlace> = {}): GooglePlace => ({ placeId, title, latitude, longitude, placeTypes: ["mosque"], ...over });
const run = (id: string, ...places: GooglePlace[]): Run => ({ id, area: `task-${id}`, places });
let db: Db;
beforeAll(async () => { db = await testDb(); });
beforeEach(async () => {
  for (const t of [mosques, googlePlaces, googleChecks]) await db.delete(t);
  await db.insert(googlePlaces).values({ googleId: "old", latitude: 24.95, longitude: 67.05 });
});
const pending = () => db.select().from(mosques).where(eq(mosques.status, "pending"));
const open = () => db.select().from(suggestions).where(eq(suggestions.status, "pending"));

describe("names from Google", () => {
  it("splits scripts and takes out labels, times and codes", () => {
    expect(splitName("Qadri Masjid قادری مسجد")).toEqual({ nameEn: "Qadri Masjid", nameUr: "قادری مسجد" });
    expect(splitName("WXMP+79 Bilal Masjid (Ahle Hadees)")).toEqual({ nameEn: "Bilal Masjid", nameUr: null });
    expect(splitName("جامع مسجد نور اہل سنت")).toEqual({ nameEn: null, nameUr: "جامع مسجد نور" });
    expect(splitName("NOOR MASJID Jumma 1:30 pm").nameEn).toBe("Noor Masjid");
    expect(splitName("Muhammadi Masjid (Ahl\u2011i Hadees)").nameEn).toBe("Muhammadi Masjid");
    expect(splitName("(جامع مسجد فاطمہ) Fatima Masjid جمعہ 1:30")).toEqual({ nameEn: "Fatima Masjid", nameUr: "جامع مسجد فاطمہ" });
    for (const [title, nameEn, nameUr] of [["جامع مسجد امام الانبیاء اھل حدیث", null, "جامع مسجد امام الانبیاء"], ["Masjid Noor Ahl-e-Hadeet", "Masjid Noor", null], ["Malook Shah Brelwi Masjid", "Malook Shah Masjid", null], ["Jamma Masjid Saddiqi Baralve", "Jamma Masjid Saddiqi", null], ["Jama Masjid Ibrahimi (Hanafi, Brelivi)", "Jama Masjid Ibrahimi", null], ["Hakimi Masjid - Dawoodi Bohra Community", "Hakimi Masjid", null], ["Noor Masjid Ahl us Sunnah", "Noor Masjid", null],
      ["Jamia Masjid Alfalah Block E", "Jamia Masjid Alfalah Block E", null], ["نئی مسجد نمبر 6", null, "نئی مسجد نمبر 6"], ["مسجد نور سیکٹر 13/5 اسکیم 41", null, "مسجد نور سیکٹر 13/5 اسکیم 41"], ["مسجد علي", null, "مسجد علی"]] as const) expect(splitName(title), title).toEqual({ nameEn, nameUr });
    expect(splitName("Aqsa").nameEn).toBe("Aqsa Masjid");
    expect(splitName("Jamia Masjid مسجد")).toEqual({ nameEn: null, nameUr: null });
  });
  it("refuses what is not clearly a mosque, and places left out for safety", () => {
    for (const t of ["Masjid", "Parking near Bilal Masjid", "Masjid Road", "Ahmadiyya Masjid", "قادیانی مسجد", "Ahmedi Masjid", "Baitul Hamd Ahmediyya Mosque", "Qadiyani Masjid", "Qadyani Masjid", "احمدي مسجد", "قادياني مسجد", "Bilal Masjid committee office", "Noor Biryani"]) expect(mosqueFrom(place("x", t)), t).toBeNull();
    expect(mosqueFrom(place("x", "Bilal Masjid", 24.9, 67.1, { placeTypes: ["store"] }))).toBeNull();
    expect(mosqueFrom(place("x", "Bilal Masjid", 24.9, 67.1, { description: "Ahmadi place of worship" }))).toBeNull();
    for (const t of ["Ahmed Ibrahim Masjid", "Qadri Masjid", "Masjid Ahmad"]) expect(mosqueFrom(place("x", t)), t).not.toBeNull();
    expect(mosqueFrom(place("x", "Bilal Masjid"))).toMatchObject({ nameEn: "Bilal Masjid" });
  });
  it("sees past spelling", () => {
    expect(alike({ nameEn: "Jamia Masjid Usman", nameUr: null }, { nameEn: "Usmania Mosque", nameUr: null })).toBe(1);
    expect(alike({ nameEn: "Bilal Masjid", nameUr: null }, { nameEn: "Quba Masjid", nameUr: null })).toBe(0);
  });
});

describe("the monthly check", () => {
  it("holds a new mosque for a moderator, once", async () => {
    expect(await takeIn(db, run("a", place("n1", "Bilal Masjid"), place("old", "Old Masjid", 24.95, 67.05), place("shop", "Noor Biryani", 24.94, 67.1, { placeTypes: ["restaurant"] })))).toEqual({ places: 3, added: 1, moved: 0 });
    const [found] = await pending();
    expect(found).toMatchObject({ googleId: "n1", nameEn: "Bilal Masjid", unchecked: true, status: "pending" });
    expect(await m.listMosques(db)).toHaveLength(0);
    expect((await db.select().from(history))[0]).toMatchObject({ action: "google", actorId: null });
    expect(await takeIn(db, run("a", place("n1", "Bilal Masjid"), place("n2", "Quba Masjid", 24.96, 67.1)))).toBeNull();
    // Turned down once, so not offered again next month.
    const mod = await addUser(db, "moderator");
    await m.setStatus(db, mod, found!.id, "hidden");
    expect(await takeIn(db, run("b", place("n1", "Bilal Masjid")))).toMatchObject({ added: 0, moved: 0 });
    await m.setStatus(db, mod, found!.id, "published");
    expect(await load(db, found!.id)).toMatchObject({ unchecked: false });
  });
  it("skips one already listed, the same one twice, places outside Karachi and pins shared by many", async () => {
    await addMosque(db, { nameEn: "Jama Masjid Usman", latitude: 24.93, longitude: 67.1 });
    const pile = Array.from({ length: 6 }, (_, i) => place(`p${i}`, `Masjid Number${"abcdef"[i]}`, 24.97, 67.12));
    const res = await takeIn(db, run("a", place("near", "Another Masjid", 24.9303, 67.1), place("same", "Usmania Masjid", 24.9315, 67.1), place("lhr", "Badshahi Masjid", 31.58, 74.31), ...pile,
      place("t1", "Taqwa Masjid", 24.95, 67.1), place("t2", "Taqwa Mosque", 24.951, 67.1)));
    expect(res).toMatchObject({ added: 1 });
    expect((await pending()).map((x) => x.googleId)).toEqual(["t1"]);
  });
  it("offers a moved pin once, and never moves it by itself", async () => {
    const at = { latitude: 24.93, longitude: 67.1 }, x = await addMosque(db, { ...at, googleId: "g", unchecked: true, times: { fajr: "06:00" } }), kept = await addMosque(db, { latitude: 24.9, longitude: 67.05, googleId: "v", isVerified: true });
    await db.insert(googlePlaces).values([{ googleId: "g", ...at }, { googleId: "v", latitude: 24.9, longitude: 67.05 }]);
    const moved = place("g", "New Name Masjid", 24.935, 67.1);
    expect(await takeIn(db, run("a", moved, place("v", "V Masjid", 24.91, 67.05)))).toMatchObject({ added: 0, moved: 1 });
    expect(await load(db, x.id)).toMatchObject({ ...at, nameEn: x.nameEn, times: { fajr: "06:00" } });
    expect(await load(db, kept.id)).toMatchObject({ latitude: 24.9 });
    const [s] = await open();
    expect(s).toMatchObject({ mosqueId: x.id, moderatorOnly: true, changes: { latitude: 24.935, longitude: 67.1 } });
    expect(await takeIn(db, run("b", moved))).toMatchObject({ moved: 0 });
    await m.decideSuggestion(db, await addUser(db, "moderator"), s!.id, true);
    expect(await load(db, x.id)).toMatchObject({ latitude: 24.935, unchecked: false, times: { fajr: "06:00" } });
    expect((await m.recentEdits(db, await addUser(db, "moderator")))[0]).toMatchObject({ action: "google pin", author: null, approver: { name: expect.any(String) as string } });
  });
  it("drops its own correction when Google moves back or a caretaker takes over", async () => {
    const mod = await addUser(db, "moderator"), at = { latitude: 24.93, longitude: 67.1 };
    const x = await addMosque(db, { ...at, googleId: "g" });
    await db.insert(googlePlaces).values({ googleId: "g", ...at });
    await takeIn(db, run("a", place("g", "G Masjid", 24.935)));
    expect(await open()).toHaveLength(1);
    await takeIn(db, run("b", place("g", "G Masjid", 24.93)));
    expect(await open()).toHaveLength(0);
    await takeIn(db, run("c", place("g", "G Masjid", 24.935)));
    await m.claimMosque(db, await addUser(db), x.id, CLAIM);
    await m.decideClaim(db, mod, (await db.select().from(claims))[0]!.id, true);
    expect(await open()).toHaveLength(0);
  });
  it("follows a better pin for one nobody has looked at, and offers one that had no pin of its own", async () => {
    await takeIn(db, run("a", place("n1", "Bilal Masjid"), ...Array.from({ length: 6 }, (_, i) => place(`p${i}`, `Masjid Taqwa${"abcdef"[i]}`, 24.97, 67.12))));
    expect(await takeIn(db, run("b", place("n1", "Bilal Masjid", 24.94), place("p0", "Quba Masjid", 24.98, 67.12)))).toMatchObject({ added: 1, moved: 0 });
    expect((await pending()).map((x) => [x.googleId, x.latitude]).sort()).toEqual([["n1", 24.94], ["p0", 24.98]]);
  });
  it("shows moderators what people sent in before anything from Google", async () => {
    await takeIn(db, run("a", place("n1", "Bilal Masjid")));
    const theirs = await addMosque(db, { status: "pending", latitude: 24.99 });
    expect((await m.moderationQueue(db, await addUser(db, "moderator"))).newMosques.map((x) => x.id)[0]).toBe(theirs.id);
  });
  it("takes at most 100 from one part and leaves the rest for next month", async () => {
    const letters = "bcdfghjklm", many = Array.from({ length: 120 }, (_, i) => place(`n${i}`, `Masjid ${letters[i % 10]}a${letters[Math.floor(i / 10) % 10]}o${letters[Math.floor(i / 100)]}r`, 24.88 + (i % 12) * 0.004, 67.05 + Math.floor(i / 12) * 0.004));
    expect(await takeIn(db, run("a", ...many))).toMatchObject({ added: 100 });
    expect(await takeIn(db, run("b", ...many))).toMatchObject({ added: 20 });
  });
  it("two parts arriving together do not add the same mosque twice", async () => {
    const res = await Promise.all([takeIn(db, run("a", place("n1", "Bilal Masjid"))), takeIn(db, run("b", place("n1", "Bilal Masjid")))]);
    expect(res.map((r) => r!.added).sort()).toEqual([0, 1]);
    expect(await lastCheck(db)).toMatchObject({ areas: 2, added: 1 });
  });
  it("stops when the list of known places is missing", async () => {
    await db.delete(googlePlaces);
    await expect(takeIn(db, run("a", place("n1", "Bilal Masjid")))).rejects.toThrow("missing");
    expect(await db.select().from(googleChecks)).toHaveLength(0);
    expect(await db.select().from(mosques).where(and(eq(mosques.googleId, "n1")))).toHaveLength(0);
  });
});

describe("reading a run", () => {
  const ID = "kgCcaTZcMH4tvFZDK", good = { userId: "TK9uDvc8JgnNAsA8z", actId: "rpGhsx64IbXMWXhHj", actorTaskId: "t", status: "SUCCEEDED", defaultDatasetId: "d" };
  const apify = (data: object | null, items: unknown = [place("a", "Bilal Masjid"), { placeId: "b" }]) => vi.fn(async (url: string | URL | Request) => (data ? Response.json(String(url).includes("/datasets/") ? items : { data }) : new Response(null, { status: 404 }))) as unknown as typeof fetch;
  it("accepts only our own finished runs", async () => {
    expect((await fetchRun(ID, apify(good)))!.places).toHaveLength(1);
    for (const bad of [{ userId: "someone" }, { actId: "other" }, { actorTaskId: undefined }, { status: "FAILED" }]) expect(await fetchRun(ID, apify({ ...good, ...bad }))).toBeNull();
    expect(await fetchRun(ID, apify(null))).toBeNull();
    const never = apify(good);
    expect(await fetchRun("../users/me/abcde", never)).toBeNull();
    expect(never).not.toHaveBeenCalled();
    await expect(fetchRun(ID, apify(good, { error: 1 }))).rejects.toThrow();
  });
});
