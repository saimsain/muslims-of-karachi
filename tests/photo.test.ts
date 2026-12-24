import { beforeAll, describe, expect, it } from "vitest";
import type { Db } from "@/db/connect";
import { rateLimits } from "@/db/schema";
import { type BoardReading, mergeBoard, oddMaghrib, timesFromBoard } from "@/lib/board";
import { timeProblems } from "@/lib/times";
import { readPhoto } from "@/server/photo";
import { addUser, fails, testDb } from "./helpers";

const WINTER = new Date("2026-12-25T07:00:00Z"), SUMMER = new Date("2026-06-21T07:00:00Z"); // Sunset 5:50 pm and 7:24 pm.
const board = (r: Partial<BoardReading> = {}): BoardReading => ({ fajr: "", dhuhr: "", asr: "", maghrib: "", maghribAfterSunset: "", isha: "", jumuah: [], ...r });

describe("times from a board", () => {
  it("works out morning and afternoon from the prayer", () => {
    const t = timesFromBoard(board({ fajr: "6:30", dhuhr: "1:15", asr: "4.30", isha: "7:45", jumuah: [{ talk: "12:45", jamaat: "1:30" }, { talk: "", jamaat: "02:15" }] }), WINTER);
    expect(t).toEqual({ fajr: "06:30", dhuhr: "13:15", asr: "16:30", isha: "19:45", jumuah: [{ talk: "12:45", jamaat: "13:30" }, { jamaat: "14:15" }] });
    expect(timeProblems(t, WINTER)).toEqual([]);
    expect(timesFromBoard(board({ dhuhr: "12:45", asr: "17:30" }), SUMMER)).toEqual({ dhuhr: "12:45", asr: "17:30" });
  });
  it("keeps Maghrib as minutes after sunset", () => {
    expect(timesFromBoard(board({ maghrib: "5:55" }), WINTER).maghrib).toMatch(/^\+[3-7]$/);
    expect(timesFromBoard(board({ maghribAfterSunset: "3" }), WINTER).maghrib).toBe("+3");
    expect(timesFromBoard(board({ maghrib: "6:34" }), new Date("2026-10-05T07:00:00Z"))).toEqual({}); // Two weeks behind the sun.
    // A clock left at its summer time.
    expect(timesFromBoard(board({ maghrib: "7:28" }), WINTER)).toEqual({});
  });
  it("notices a board or photo from another season", () => {
    const october = board({ fajr: "6:00", dhuhr: "1:15", asr: "5:00", maghrib: "6:05", isha: "7:45", jumuah: [{ talk: "", jamaat: "1:40" }] });
    expect(timesFromBoard(october, WINTER)).toEqual({ fajr: "06:00", dhuhr: "13:15", asr: "17:00", isha: "19:45", jumuah: [{ jamaat: "13:40" }] });
    expect(oddMaghrib(october, WINTER)).toBe("18:05");
    expect(oddMaghrib(october, new Date("2026-10-16T07:00:00Z"))).toBeNull();
    expect(oddMaghrib(board({ fajr: "6:00" }), WINTER)).toBeNull();
  });
  it("does not drop what the listing already had", () => {
    const listed = { fajr: "06:00", jumuah: [{ talk: "12:45", jamaat: "13:30" }, { jamaat: "14:15" }] };
    expect(mergeBoard(listed, { fajr: "06:30", jumuah: [{ jamaat: "13:30" }] })).toEqual({ ...listed, fajr: "06:30" });
    expect(mergeBoard(listed, { jumuah: [{ jamaat: "13:30" }, { jamaat: "14:30" }] }).jumuah).toEqual([{ talk: "12:45", jamaat: "13:30" }, { jamaat: "14:30" }]);
    expect(mergeBoard({}, { jumuah: [{ jamaat: "13:30" }] })).toEqual({ jumuah: [{ jamaat: "13:30" }] });
  });
  it("leaves out what cannot be right", () => {
    expect(timesFromBoard(board({ fajr: "9:30", dhuhr: "13:75", asr: "soon", isha: "3:00", jumuah: [{ talk: "", jamaat: "9:00" }] }), WINTER)).toEqual({});
    expect(timesFromBoard(board({ jumuah: [{ talk: "2:30", jamaat: "1:30" }] }), WINTER)).toEqual({ jumuah: [{ jamaat: "13:30" }] });
  });
});

describe("reading a photo", () => {
  let db: Db;
  beforeAll(async () => { db = await testDb(); });
  const jpeg = new Uint8Array([0xff, 0xd8, 1, 2]);
  const says = (r: object) => Response.json({ steps: [{ type: "thought" }, { type: "model_output", content: [{ type: "text", text: JSON.stringify(r) }] }] });
  const good = { isBoard: true, ...board({ fajr: "6:30" }) };
  const read = async (ask: typeof fetch, o: { user?: string; sender?: string; country?: string | null; photo?: Uint8Array; key?: string } = {}) =>
    readPhoto(db, o.user ?? (await addUser(db)).id, o.sender ?? "s", o.photo ?? jpeg, o.country ?? "PK", WINTER, o.key ?? "k", ask);

  it("asks the second model when the first cannot answer", async () => {
    const asked: { model: string; store: boolean }[] = [];
    const ask = (async (_: unknown, init: RequestInit) => { asked.push(JSON.parse(init.body as string)); return asked.length === 1 ? new Response("busy", { status: 429 }) : says(good); }) as typeof fetch;
    expect(await read(ask)).toEqual({ times: { fajr: "06:30" }, odd: null });
    expect(new Set(asked.map((a) => a.model)).size).toBe(2);
    expect(asked.every((a) => a.store === false)).toBe(true);
  });
  it("says so when it cannot help", async () => {
    await fails(read(async () => { throw new Error("no network"); }), "err.photoBusy");
    await fails(read(async () => says({ hello: 1 })), "err.photoBusy");
    await fails(read(async () => says({ ...good, isBoard: false })), "err.photoNone");
    await fails(read(async () => says({ isBoard: true, ...board() })), "err.photoNone");
    await fails(read(async () => says(good), { photo: new Uint8Array([1, 2, 3]) }), "err.photoFile");
    await fails(read(async () => says(good), { key: "" }), "err.photoBusy");
    await fails(read(async () => says(good), { country: "DE" }), "err.photoBusy");
  });
  it("stays inside the free allowance", async () => {
    const user = (await addUser(db)).id;
    for (let i = 0; i < 20; i++) await read(async () => says(good), { user });
    await fails(read(async () => says(good), { user }), "err.tooMany");
    const never = async () => { throw new Error("must not be asked"); };
    await db.update(rateLimits).set({ count: 60 });
    await fails(read(never), "err.tooMany");
    await db.update(rateLimits).set({ count: 400 });
    await fails(read(never, { sender: "somebody else" }), "err.photoBusy");
  });
});
