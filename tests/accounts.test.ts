import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import type { Db } from "@/db/connect";
import { rateLimits, sessions, users } from "@/db/schema";
import * as a from "@/server/accounts";
import { groupAddress, visitorAddress } from "@/server/address";
import { addUser, fails, testDb } from "./helpers";

let db: Db;
beforeAll(async () => { db = await testDb(); });
const person = (contact: string) => ({ name: "Ahmed", contact, password: "correct horse" });

describe("accounts", () => {
  it("sign in with the same number written differently", async () => {
    const u = await a.register(db, person("0300 5550001"), "r");
    expect(u.passwordHash).not.toContain("correct");
    expect((await a.signIn(db, { contact: "+92 300 5550001", password: "correct horse" }, "s1")).id).toBe(u.id);
    await fails(a.signIn(db, { contact: "03005550001", password: "wrong horse" }, "s1"), "err.signIn");
    await fails(a.signIn(db, { contact: "03005559999", password: "correct horse" }, "s1"), "err.signIn");
    await fails(a.register(db, person("923005550001"), "r"), "err.contactTaken");
  });
  it("checks what is typed", async () => {
    await fails(a.register(db, person("hello"), "r"), "err.contact");
    await fails(a.register(db, { ...person("a@b.co"), password: "short" }, "r"), "err.passwordShort");
    expect((await a.register(db, person("Ahmed@Example.com"), "r")).email).toBe("ahmed@example.com");
  });
  it("stops password guessing without locking the owner out", async () => {
    await a.register(db, person("03005550007"), "r");
    const guess = (sender: string) => a.signIn(db, { contact: "03005550007", password: "guess guess" }, sender);
    for (let i = 0; i < 10; i++) await fails(guess("stranger"), "err.signIn");
    await fails(guess("stranger"), "err.tooMany");
    await a.signIn(db, { contact: "03005550007", password: "correct horse" }, "owner");
    // Many addresses together still meet a ceiling.
    await db.insert(rateLimits).values({ key: "signin:+923005550007", count: 100, resetAt: new Date(Date.now() + 60_000) }).onConflictDoUpdate({ target: rateLimits.key, set: { count: 100 } });
    await fails(guess("another"), "err.tooMany");
  });
  it("counts a registration only when the form is complete", async () => {
    for (let i = 0; i < 3; i++) await fails(a.register(db, { ...person("a@b.co"), password: "short" }, "counted"), "err.passwordShort");
    expect(await db.select().from(rateLimits).where(eq(rateLimits.key, "register:counted"))).toHaveLength(0);
  });
  it("groups a visitor's addresses and does not believe headers anyone can send", () => {
    const from = (h: Record<string, string>, trusted?: string) => visitorAddress((n) => h[n] ?? null, trusted);
    expect(from({ "x-real-ip": "6.6.6.6", "x-forwarded-for": "9.9.9.9, 1.2.3.4" })).toBe("1.2.3.4");
    expect(from({ "cf-connecting-ip": "5.5.5.5", "x-forwarded-for": "1.2.3.4" }, "cf-connecting-ip")).toBe("5.5.5.5");
    expect(from({})).toBe("local");
    expect(groupAddress("2001:db8:1:2:3:4:5:6")).toBe(groupAddress("2001:0db8:0001:0002::9"));
    expect(groupAddress("2001:db8::1")).not.toBe(groupAddress("2001:db8:0:1::1"));
    expect([groupAddress("::ffff:1.2.3.4"), groupAddress("1.2.3.4:5678")]).toEqual(["1.2.3.4", "1.2.3.4"]);
  });
  it("sessions end when they expire or are closed", async () => {
    const u = await addUser(db), t = await a.createSession(db, u.id);
    expect((await a.sessionUser(db, t))?.id).toBe(u.id);
    expect(JSON.stringify(await db.select().from(sessions))).not.toContain(t);
    await db.update(sessions).set({ expiresAt: new Date(0) }).where(eq(sessions.userId, u.id));
    expect(await a.sessionUser(db, t)).toBeNull();
  });
  it("reset links work once, sign other devices out, and cannot target moderators", async () => {
    const u = await a.register(db, person("03005550020"), "r"), mod = await addUser(db, "moderator"), old = await a.createSession(db, u.id);
    await fails(a.createResetLink(db, u, "03005550020"), "err.notAllowed");
    const t = await a.createResetLink(db, mod, "03005550020");
    await a.resetPassword(db, t, "a new password", "r");
    expect(await a.sessionUser(db, old)).toBeNull();
    await a.signIn(db, { contact: "03005550020", password: "a new password" }, "s2");
    await fails(a.resetPassword(db, t, "a third password", "r"), "err.resetGone");
    await db.update(users).set({ role: "moderator" }).where(eq(users.id, u.id));
    await fails(a.createResetLink(db, mod, "03005550020"), "err.notAllowed");
  });
});
