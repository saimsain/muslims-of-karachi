import { and, eq, sql } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { Db } from "@/db/connect";
import { claims, history, invites, memberships, mosques, sessions, suggestions, type Mosque, type User } from "@/db/schema";
import { createSession, sessionUser } from "@/server/accounts";
import * as m from "@/server/mosques";
import { seedMosques } from "@/db/seed";
import { changesSchema, mentionsSect, stable } from "@/lib/mosque-fields";
import { timesAge } from "@/lib/times";
import { addMosque, addUser, CLAIM, fails, load, testDb } from "./helpers";

let db: Db, mod: User, imam: User, home: Mosque;
beforeAll(async () => { db = await testDb(); });
/** The same person each time for the same label. */
const people = new Map<string, User>();
const by = async (label: string) => people.get(label) ?? people.set(label, await addUser(db)).get(label)!;
const claimAndApprove = async (user: User, mosqueId: string) => {
  await m.claimMosque(db, user, mosqueId, CLAIM);
  const [c] = await db.select().from(claims).where(and(eq(claims.mosqueId, mosqueId), eq(claims.userId, user.id)));
  await m.decideClaim(db, mod, c!.id, true);
};
beforeEach(async () => {
  [mod, imam, home] = [await addUser(db, "moderator"), await addUser(db), await addMosque(db)];
  await claimAndApprove(imam, home.id);
});

describe("claims", () => {
  it("approval verifies the mosque and makes the claimant its caretaker", async () => {
    expect(await load(db, home.id)).toMatchObject({ isVerified: true, verifiedVia: "claim", vouchedBy: null });
    expect((await m.myMosques(db, imam.id)).map((x) => x.id)).toEqual([home.id]);
  });
  it("only one of several claimants can win, even when approved at the same moment", async () => {
    const target = await addMosque(db), people = [await addUser(db), await addUser(db)];
    for (const p of people) await m.claimMosque(db, p, target.id, CLAIM);
    const open = await db.select().from(claims).where(eq(claims.mosqueId, target.id));
    const res = await Promise.allSettled(open.map((c) => m.decideClaim(db, mod, c.id, true)));
    expect(res.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(await db.select().from(memberships).where(eq(memberships.mosqueId, target.id))).toHaveLength(1);
    expect((await db.select().from(claims).where(eq(claims.mosqueId, target.id))).map((c) => c.status).sort()).toEqual(["approved", "closed"]);
  });
  it("refuses members, own claims, repeats and mosques that have a caretaker", async () => {
    const target = await addMosque(db), other = await addUser(db);
    await m.claimMosque(db, other, target.id, CLAIM);
    await fails(m.claimMosque(db, other, target.id, CLAIM), "err.claimOpen");
    const [c] = await db.select().from(claims).where(eq(claims.mosqueId, target.id));
    await fails(m.decideClaim(db, other, c!.id, true), "err.notAllowed");
    await fails(m.claimMosque(db, other, home.id, CLAIM), "err.alreadyClaimed");
    await m.claimMosque(db, mod, target.id, CLAIM);
    const [own] = await db.select().from(claims).where(eq(claims.userId, mod.id));
    await fails(m.decideClaim(db, mod, own!.id, true), "err.ownClaim");
  });
});

describe("invites", () => {
  it("reading a link does not use it, accepting does, once", async () => {
    const target = await addMosque(db), guest = await addUser(db);
    const token = await m.createInvite(db, imam, home.id, { mosqueId: target.id });
    expect(await m.readInvite(db, token)).toMatchObject({ target: { id: target.id } });
    expect(await m.readInvite(db, token)).not.toBeNull();
    const second = await addUser(db);
    const res = await Promise.allSettled([m.acceptInvite(db, guest, token, {}), m.acceptInvite(db, second, token, {})]);
    expect(res.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(await load(db, target.id)).toMatchObject({ isVerified: true, verifiedVia: "invite", vouchedBy: home.id });
    expect(await m.readInvite(db, token)).toBeNull();
    expect(JSON.stringify(await db.select().from(invites))).not.toContain(token);
  });
  it("a new mosque stays off the map until a moderator publishes it, and cannot invite others", async () => {
    const guest = await addUser(db);
    const token = await m.createInvite(db, imam, home.id, { newName: "Masjid Noor" });
    const { mosqueId, live } = await m.acceptInvite(db, guest, token, { nameEn: "Masjid Noor", latitude: 24.93, longitude: 67.1 });
    expect(live).toBe(false);
    const row = await load(db, mosqueId);
    expect(await m.mosqueBySlug(db, row.slug)).toBeNull();
    await fails(m.createInvite(db, guest, mosqueId, { newName: "Another one" }), "err.notVerified");
    await m.setStatus(db, mod, mosqueId, "published");
    expect(await m.mosqueBySlug(db, row.slug)).toMatchObject({ isVerified: true });
  });
  it("a failed acceptance leaves the invite usable", async () => {
    const guest = await addUser(db);
    const token = await m.createInvite(db, imam, home.id, { newName: "Masjid Noor" });
    await fails(m.acceptInvite(db, guest, token, { nameEn: "Masjid Noor", latitude: 25.39, longitude: 67.5 }), "err.outside");
    expect(await m.readInvite(db, token)).not.toBeNull();
  });
  it("cannot take a mosque that already has a caretaker, before or after sending", async () => {
    const target = await addMosque(db), first = await addUser(db), guest = await addUser(db);
    const token = await m.createInvite(db, imam, home.id, { mosqueId: target.id });
    await claimAndApprove(first, target.id);
    expect(await m.readInvite(db, token)).toBeNull();
    await fails(m.acceptInvite(db, guest, token, {}), "err.alreadyClaimed");
    await fails(m.createInvite(db, imam, home.id, { mosqueId: target.id }), "err.alreadyClaimed");
  });
  it("is for other people, waits for a moderator when the mosque is claimed, and stops at five a week", async () => {
    const target = await addMosque(db), guest = await addUser(db), rival = await addUser(db);
    const token = await m.createInvite(db, imam, home.id, { mosqueId: target.id });
    await fails(m.acceptInvite(db, imam, token, {}), "err.ownInvite");
    await m.claimMosque(db, rival, target.id, CLAIM);
    await fails(m.acceptInvite(db, guest, token, {}), "err.claimPending");
    await fails(m.createInvite(db, imam, home.id, { mosqueId: target.id }), "err.claimPending");
    expect((await db.select().from(claims).where(eq(claims.mosqueId, target.id)))[0]!.status).toBe("pending");
    const accept = async () => m.acceptInvite(db, await addUser(db), await m.createInvite(db, imam, home.id, { mosqueId: (await addMosque(db)).id }), {});
    for (let i = 0; i < 5; i++) await accept();
    await fails(accept(), "err.inviteWeek");
  });
  it("stops at five open, and refuses expired, cancelled and other people's", async () => {
    const tokens: string[] = [];
    for (let i = 0; i < 5; i++) tokens.push(await m.createInvite(db, imam, home.id, { newName: `New mosque ${i}` }));
    await fails(m.createInvite(db, imam, home.id, { newName: "One more" }), "err.inviteLimit");
    const [first, second] = await db.select().from(invites).where(eq(invites.invitingMosqueId, home.id)).orderBy(invites.createdAt);
    await fails(m.cancelInvite(db, await addUser(db), home.id, first!.id), "err.notAllowed");
    await m.cancelInvite(db, imam, home.id, first!.id);
    await db.update(invites).set({ expiresAt: new Date(Date.now() - 1000) }).where(eq(invites.id, second!.id));
    const guest = await addUser(db);
    for (const t of [tokens[0]!, tokens[1]!, "nonsense"]) await fails(m.acceptInvite(db, guest, t, { nameEn: "Xyz", latitude: 24.93, longitude: 67.1 }), "err.inviteGone");
  });
});

describe("revoking", () => {
  it("removes access, sessions and open invites, flags those vouched for, and restores the listing", async () => {
    const target = await addMosque(db), guest = await addUser(db);
    await m.acceptInvite(db, guest, await m.createInvite(db, imam, home.id, { mosqueId: target.id }), {});
    const open = await m.createInvite(db, imam, home.id, { newName: "Masjid Noor" });
    await m.editOwnMosque(db, imam, home.id, { notes: "Bad information", phone: "03001234567", womensSpace: true });
    const session = await createSession(db, imam.id);
    await m.revokeMosque(db, mod, home.id, true);
    expect(await load(db, home.id)).toMatchObject({ isVerified: false, notes: null, phone: null, womensSpace: null, latitude: home.latitude });
    expect(await sessionUser(db, session)).toBeNull();
    expect(await m.readInvite(db, open)).toBeNull();
    expect(await load(db, target.id)).toMatchObject({ isVerified: true, needsReview: true });
    await fails(m.editOwnMosque(db, imam, home.id, { notes: "Again" }), "err.notAllowed");
    await fails(m.createInvite(db, guest, target.id, { newName: "Chain" }), "err.notVerified");
    await m.clearReview(db, mod, target.id);
    await m.createInvite(db, guest, target.id, { newName: "Chain" });
    const next = await addUser(db);
    await claimAndApprove(next, home.id);
    expect((await load(db, home.id)).isVerified).toBe(true);
    expect((await db.select().from(sessions).where(eq(sessions.userId, imam.id)))).toHaveLength(0);
  });
  it("accepting an invite while its mosque is being revoked never leaves an unflagged mosque", async () => {
    for (let i = 0; i < 5; i++) {
      const [from, target, who, guest] = [await addMosque(db), await addMosque(db), await addUser(db), await addUser(db)];
      await claimAndApprove(who, from.id);
      const token = await m.createInvite(db, who, from.id, { mosqueId: target.id });
      const [accepted, revoked] = await Promise.allSettled([m.acceptInvite(db, guest, token, {}), m.revokeMosque(db, mod, from.id, true), m.editOwnMosque(db, who, from.id, { notes: "Late edit" })]);
      expect(revoked.status).toBe("fulfilled");
      expect(await load(db, target.id)).toMatchObject(accepted.status === "fulfilled" ? { isVerified: true, needsReview: true } : { isVerified: false });
      await fails(m.editOwnMosque(db, who, from.id, { notes: "After" }), "err.notAllowed");
      if (accepted.status === "rejected") expect(accepted.reason).toMatchObject({ key: "err.inviteGone" });
    }
  });
  it("restores dates in the times it puts back", async () => {
    const x = await addMosque(db, { times: { isha: "20:00" }, timesUpdatedAt: new Date("2026-12-01T00:00:00Z"), timesSource: "community" }), u = await addUser(db);
    await claimAndApprove(u, x.id);
    await m.editOwnMosque(db, u, x.id, { times: { isha: "20:30" } });
    await m.revokeMosque(db, mod, x.id, true);
    expect(await load(db, x.id)).toMatchObject({ times: { isha: "20:00" }, timesUpdatedAt: new Date("2026-12-01T00:00:00Z"), timesSource: "community" });
  });
});

it("a moderator can search the verified list and see who vouched", async () => {
  const target = await addMosque(db, { nameEn: "Quite 100% Unusual" }), guest = await addUser(db);
  await m.acceptInvite(db, guest, await m.createInvite(db, imam, home.id, { mosqueId: target.id }), {});
  const { verified } = await m.moderationQueue(db, mod, "100%");
  expect(verified).toHaveLength(1);
  expect(verified[0]).toMatchObject({ id: target.id, voucher: { nameEn: home.nameEn, isVerified: true } });
  for (const typed of [guest.phone!, guest.phone!.replace("+92", "0"), guest.phone!.replace(/^\+92(\d{3})/, "0$1-")]) expect((await m.moderationQueue(db, mod, typed)).verified.map((v) => v.id), typed).toEqual([target.id]);
  await db.update(mosques).set({ nameEn: null, nameUr: "مسجد نور" }).where(eq(mosques.id, home.id));
  expect((await m.moderationQueue(db, mod, "100%")).verified[0]!.voucher).toMatchObject({ nameUr: "مسجد نور", isVerified: true });
});
it("nearby mosques come nearest first, without the mosque itself or hidden ones", async () => {
  const at = (d: number, over = {}) => addMosque(db, { latitude: 25.2 + d, longitude: 66.9, ...over });
  const [here, far, close] = [await at(0), await at(0.02), await at(0.001)];
  await at(0.0005, { status: "hidden" });
  expect((await m.nearbyMosques(db, here)).slice(0, 2).map((x) => x.id)).toEqual([close.id, far.id]);
});

describe("edits", () => {
  it("details go live and are recorded; name and pin wait for a moderator", async () => {
    expect(await m.editOwnMosque(db, imam, home.id, { parking: true, nameEn: "Grand Mosque", times: { isha: "20:00" } })).toEqual({ held: true });
    expect(await load(db, home.id)).toMatchObject({ parking: true, nameEn: home.nameEn, timesSource: "admin" });
    const [s] = await db.select().from(suggestions).where(eq(suggestions.mosqueId, home.id));
    await fails(m.decideSuggestion(db, imam, s!.id, true), "err.notAllowed");
    await m.decideSuggestion(db, mod, s!.id, true);
    expect((await load(db, home.id)).nameEn).toBe("Grand Mosque");
    expect((await db.select().from(history).where(and(eq(history.mosqueId, home.id), eq(history.action, "edit"))))[0]!.before).toMatchObject({ parking: null });
  });
  it("other people's mosques are out of reach", async () => {
    const stranger = await addUser(db);
    await fails(m.editOwnMosque(db, stranger, home.id, { parking: true }), "err.notAllowed");
    await fails(m.createInvite(db, stranger, home.id, { newName: "Mine" }), "err.notAllowed");
    for (const f of [m.setStatus(db, imam, home.id, "hidden"), m.revokeMosque(db, imam, home.id, true), m.setRamadan(db, imam, true), m.moderationQueue(db, imam), m.clearReview(db, imam, home.id)]) await fails(f, "err.notAllowed");
  });
  it("a moderator can take a listing off the site entirely", async () => {
    await m.setStatus(db, mod, home.id, "hidden");
    expect(await m.mosqueBySlug(db, home.slug)).toBeNull();
    expect((await m.listMosques(db)).some((x) => x.id === home.id)).toBe(false);
    await fails(m.suggestEdit(db, await by("s"), home.id, { parking: true }, ""), "err.notFound");
    await fails(m.editOwnMosque(db, imam, home.id, { parking: true }), "err.notAllowed");
  });
});

describe("help from the public", () => {
  it("a correction waits, then the caretaker applies it", async () => {
    await m.suggestEdit(db, await by("v1"), home.id, { times: { fajr: "06:30" } }, "Seen on the board");
    expect((await load(db, home.id)).times).toEqual({});
    const [s] = await m.caretakerSuggestions(db, home.id);
    await fails(m.decideSuggestion(db, await addUser(db), s!.id, true), "err.notAllowed");
    await m.decideSuggestion(db, imam, s!.id, true);
    expect(await load(db, home.id)).toMatchObject({ times: { fajr: "06:30" }, timesSource: "community" });
    await fails(m.decideSuggestion(db, imam, s!.id, true), "err.alreadyDecided");
  });
  it("keeps who sent a correction and who approved it, for moderators only", async () => {
    const x = await addMosque(db, { times: { asr: "16:00" } }), sender = await addUser(db);
    await m.suggestEdit(db, sender, x.id, { times: { fajr: "06:30", asr: null }, parking: true }, "");
    expect((await m.moderationQueue(db, mod)).openSuggestions.find((s) => s.mosque.id === x.id)!.person).toEqual({ name: sender.name, phone: sender.phone, email: null });
    const [s] = await m.caretakerSuggestions(db, x.id);
    expect(Object.keys(s!)).toEqual(["id", "changes", "note", "createdAt"]);
    await m.decideSuggestion(db, mod, s!.id, true);
    await m.editOwnMosque(db, imam, home.id, { parking: true });
    const added = await m.submitMosque(db, sender, { nameEn: "Sent In", latitude: 24.94, longitude: 67.1 }, null);
    expect((await m.moderationQueue(db, mod)).newMosques.find((q) => q.id === added)!.person).toMatchObject({ name: sender.name });
    const edits = await m.recentEdits(db, mod), of = (slug: string) => edits.find((e) => e.mosque.slug === slug)!;
    expect(of(x.slug)).toMatchObject({ action: "suggestion", author: { name: sender.name }, approver: { name: mod.name }, before: { times: { asr: "16:00" } }, after: { times: { fajr: "06:30" }, parking: true } });
    expect(of(home.slug)).toMatchObject({ action: "edit", author: { name: imam.name }, approver: null });
    expect((await m.recentEdits(db, mod, sender.phone!.replace("+92", "0"))).map((e) => e.action).sort()).toEqual(["submitted", "suggestion"]);
    await fails(m.recentEdits(db, imam), "err.notAllowed");
  });
  it("a caretaker's new pin leaves their wider correction waiting, and the history keeps both halves of the pin", async () => {
    const x = await addMosque(db), who = await addUser(db);
    await m.suggestEdit(db, who, x.id, { nameEn: "Better Name", times: { fajr: "06:30" } }, "");
    await claimAndApprove(who, x.id);
    const pin = Number((x.latitude + 0.001).toFixed(6)), waiting = async () => (await m.moderationQueue(db, mod)).openSuggestions.filter((s) => s.mosque.id === x.id).map((s) => s.suggestion);
    await m.editOwnMosque(db, who, x.id, { latitude: pin });
    expect((await waiting()).map((s) => Object.keys(s.changes).sort())).toEqual([["nameEn", "times"], ["latitude"]]);
    await m.decideSuggestion(db, mod, (await waiting())[1]!.id, true);
    const last = async () => (await m.recentEdits(db, mod)).find((e) => e.mosque.slug === x.slug)!;
    expect(await last()).toMatchObject({ author: { name: who.name }, before: { latitude: x.latitude, longitude: x.longitude }, after: { latitude: pin, longitude: x.longitude } });
    await m.revokeMosque(db, mod, x.id, true);
    expect(await last()).toMatchObject({ action: "revoked", author: { name: mod.name } });
  });
  it("reports and name changes never go to the caretaker being reported", async () => {
    await m.reportMosque(db, home.id, "notMosque", "", "v2");
    await m.suggestEdit(db, await by("v2"), home.id, { nameEn: "Other name" }, "");
    expect(await m.caretakerSuggestions(db, home.id)).toEqual([]);
    expect((await m.moderationQueue(db, mod)).openSuggestions.filter((s) => s.mosque.id === home.id)).toHaveLength(2);
  });
  it("rejects empty, absurd, sect-labelled and repeated suggestions", async () => {
    await fails(m.suggestEdit(db, await by("v3"), home.id, { parking: null }, ""), "err.noChange");
    await fails(m.suggestEdit(db, await by("v3"), home.id, { times: { fajr: "18:30" } }, ""), "err.timeRange");
    await fails(m.suggestEdit(db, await by("v3"), home.id, { notes: "A Barelvi mosque" }, ""), "err.sect");
    await fails(m.suggestEdit(db, await by("v3"), home.id, { isVerified: true }, ""), "err.invalid");
    for (let i = 0; i < 4; i++) await m.suggestEdit(db, await by("v3"), home.id, { notes: `Note ${i}` }, "");
    await fails(m.suggestEdit(db, await by("v3"), home.id, { notes: "Note 5" }, ""), "err.tooMany");
  });
  it("confirming needs times, counts once a day, and is cleared when times change", async () => {
    const confirm = async (who = "v4") => m.confirmTimes(db, home.id, stable((await load(db, home.id)).times), who);
    await fails(confirm(), "err.noTimes");
    await m.editOwnMosque(db, imam, home.id, { times: { isha: "20:00" } });
    const seen = stable({ isha: "20:00" });
    await confirm();
    const first = (await load(db, home.id)).timesConfirmedAt;
    expect(first).not.toBeNull();
    await confirm();
    expect((await load(db, home.id)).timesConfirmedAt).toEqual(first);
    await m.editOwnMosque(db, imam, home.id, { times: { isha: "20:15" } });
    expect((await load(db, home.id)).timesConfirmedAt).toBeNull();
    await fails(m.confirmTimes(db, home.id, seen, "v9"), "err.timesChanged");
    await confirm();
    expect((await load(db, home.id)).timesConfirmedAt).not.toBeNull();
  });
  it("a change to one prayer keeps newer changes to others, and only that one looks fresh", async () => {
    const old = new Date("2026-08-01T00:00:00Z");
    const x = await addMosque(db, { times: { fajr: "06:30", isha: "20:00" }, timesUpdatedAt: old, timesSource: "community" });
    await m.suggestEdit(db, await by("t1"), x.id, { times: { isha: "20:15" } }, "");
    await m.suggestEdit(db, await by("t2"), x.id, { times: { fajr: "06:15" } }, "");
    for (const s of await m.caretakerSuggestions(db, x.id)) await m.decideSuggestion(db, mod, s.id, true);
    expect((await load(db, x.id)).times).toEqual({ fajr: "06:15", isha: "20:15" });
    await m.suggestEdit(db, await by("t2"), x.id, { times: { fajr: null, asr: "16:30" } }, "");
    await m.decideSuggestion(db, mod, (await m.caretakerSuggestions(db, x.id))[0]!.id, true);
    expect((await load(db, x.id)).times).toEqual({ asr: "16:30", isha: "20:15" });
    const y = await addMosque(db, { times: { fajr: "06:30", isha: "20:00" }, timesUpdatedAt: old });
    await m.suggestEdit(db, await by("t1"), y.id, { times: { isha: "20:15" } }, "");
    await m.decideSuggestion(db, mod, (await m.caretakerSuggestions(db, y.id))[0]!.id, true);
    expect(timesAge(await load(db, y.id))!.oldest).toEqual(old);
  });
  it("a filled field can be emptied", async () => {
    await m.editOwnMosque(db, imam, home.id, { notes: "Gate closes at ten", phone: "03001234567" });
    await m.editOwnMosque(db, imam, home.id, { notes: null, phone: "" });
    expect(await load(db, home.id)).toMatchObject({ notes: null, phone: null });
    await m.editOwnMosque(db, imam, home.id, { parking: true, address: "Street 4" });
    await m.suggestEdit(db, await by("e1"), home.id, { address: "" }, "");
    await m.decideSuggestion(db, imam, (await m.caretakerSuggestions(db, home.id))[0]!.id, true);
    expect((await load(db, home.id)).address).toBeNull();
  });
  it("corrections never crowd out reports, and a newer one replaces the sender's own", async () => {
    const x = await addMosque(db);
    await m.suggestEdit(db, await by("q0"), x.id, { parking: true }, "");
    await m.suggestEdit(db, await by("q0"), x.id, { wheelchair: true }, "");
    await m.suggestEdit(db, await by("q0"), x.id, { parking: false }, "");
    expect((await m.caretakerSuggestions(db, x.id)).map((s) => s.changes)).toEqual([{ wheelchair: true }, { parking: false }]);
    for (let i = 1; i <= 18; i++) await m.suggestEdit(db, await by(`q${i}`), x.id, { notes: `Note ${i}` }, "");
    await fails(m.suggestEdit(db, await by("q99"), x.id, { notes: "Full" }, ""), "err.queueFull");
    await m.reportMosque(db, x.id, "closed", "", "q99");
  });
  it("remembers both the start and the end of Ramadan", async () => {
    expect(await m.season(db)).toEqual({ ramadan: false, since: null });
    await m.setRamadan(db, mod, true);
    const { since } = await m.season(db);
    await m.setRamadan(db, mod, true);
    expect(await m.season(db)).toEqual({ ramadan: true, since });
    await m.editOwnMosque(db, imam, home.id, { times: { isha: "20:00" } });
    const confirm = () => m.confirmTimes(db, home.id, stable({ isha: "20:00" }), "r1");
    await confirm();
    await m.setRamadan(db, mod, false);
    const before = (await load(db, home.id)).timesConfirmedAt!;
    await confirm();
    expect((await load(db, home.id)).timesConfirmedAt!.getTime()).toBeGreaterThan(before.getTime());
    expect(await m.season(db)).toMatchObject({ ramadan: false, since: expect.any(Date) as Date });
  });
  it("a new mosque stays private until published; one with a claim is published by approving it", async () => {
    const u = await addUser(db), pin = { nameUr: "مسجد نور", latitude: 24.93, longitude: 67.1 };
    const a = await m.submitMosque(db, u, pin, null);
    expect((await m.listMosques(db)).some((x) => x.id === a)).toBe(false);
    await fails(m.submitMosque(db, u, { ...pin, nameUr: "" }, null), "err.mosqueName");
    await fails(m.submitMosque(db, u, { nameEn: "No pin" }, null), "err.pin");
    const b = await m.submitMosque(db, u, pin, CLAIM);
    const [c] = await db.select().from(claims).where(eq(claims.mosqueId, b));
    await m.decideClaim(db, mod, c!.id, true);
    expect(await load(db, b)).toMatchObject({ status: "published", isVerified: true });
  });
});

it("seeding again adds nothing, and gives way when an address is taken", async () => {
  const fresh = await testDb();
  const [first] = (await import("../data/seed/mosques.json")).default.mosques;
  await addMosque(fresh, { slug: first!.slug });
  const added = await seedMosques(fresh);
  expect(added).toBeGreaterThan(2500);
  expect((await fresh.select().from(mosques).where(eq(mosques.osmId, first!.osm)))[0]!.slug).toBe(`${first!.slug}-2`);
  expect(await seedMosques(fresh)).toBe(0);
  expect([mentionsSect("مسجد حسنین"), mentionsSect("سنی مسجد"), mentionsSect("جامع مسجد دیوبندی"), mentionsSect("جماعت احمدیہ"), mentionsSect("قادیانیوں")]).toEqual([false, true, true, true, true]);
  // Google's listings are marked, name no school of thought, and stay off once a moderator hides them.
  const google = (await import("../data/seed/google.json")).default.mosques, rows = await fresh.select().from(mosques);
  expect(rows.filter((x) => x.googleId)).toHaveLength(google.length);
  expect(google.filter((x) => mentionsSect(x.nameEn) || mentionsSect(x.nameUr))).toEqual([]);
  expect(google.filter((x) => !changesSchema.safeParse({ nameEn: x.nameEn, nameUr: x.nameUr, latitude: x.lat, longitude: x.lng }).success)).toEqual([]);
  await fresh.update(mosques).set({ status: "hidden" }).where(eq(mosques.googleId, google[0]!.google));
  expect(await seedMosques(fresh)).toBe(0);
  const open = await m.listMosques(fresh);
  expect(open).toHaveLength(rows.length - 1);
  expect(open.filter((x) => x.unchecked)).toHaveLength(google.length - 1);
}, 90_000);
it("every table is closed to the web access a host may add", async () => {
  const { rows } = await db.execute(sql`select relname, relrowsecurity as shut from pg_class where relkind = 'r' and relnamespace = 'public'::regnamespace`) as unknown as { rows: { relname: string; shut: boolean }[] };
  expect(rows.length).toBeGreaterThan(9);
  expect(rows.filter((r) => !r.shut)).toEqual([]);
});
it("public data never says who runs a mosque or who vouched for it", async () => {
  const keys = Object.keys((await m.listMosques(db))[0]!);
  for (const k of ["vouchedBy", "verifiedVia", "needsReview", "status", "osmId", "googleId"]) expect(keys).not.toContain(k);
  expect(await db.select().from(mosques).limit(1)).toHaveLength(1);
});
