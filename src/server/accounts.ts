import { and, eq, gt, isNull, lt, sql } from "drizzle-orm";
import { z } from "zod";
import type { Db } from "@/db/connect";
import { passwordResets, rateLimits, sessions, users, type User } from "@/db/schema";
import { cleanText, normalizePhone } from "@/lib/mosque-fields";
import { hashPassword, hashToken, newToken, verifyPassword } from "./crypto";
import { AppError } from "./errors";

const HOUR = 3_600_000;
export const SESSION_DAYS = 60;
const SESSION_MS = SESSION_DAYS * 24 * HOUR;

/** Counts one use of `key` and throws once the limit for the window is passed. */
export async function limit(db: Db, key: string, max: number, windowMs: number) {
  const resetAt = new Date(Date.now() + windowMs);
  const [row] = await db.insert(rateLimits).values({ key, count: 1, resetAt })
    .onConflictDoUpdate({
      target: rateLimits.key,
      set: {
        count: sql`case when ${rateLimits.resetAt} < now() then 1 else ${rateLimits.count} + 1 end`,
        resetAt: sql`case when ${rateLimits.resetAt} < now() then excluded.reset_at else ${rateLimits.resetAt} end`,
      },
    }).returning({ count: rateLimits.count });
  if (row!.count > max) throw new AppError("err.tooMany");
}
export const cleanUp = async (db: Db) => {
  await db.delete(rateLimits).where(lt(rateLimits.resetAt, new Date()));
  await db.delete(sessions).where(lt(sessions.expiresAt, new Date()));
};

/** People sign in with a mobile number or an email address, typed into one box. */
export function parseContact(raw: string): { phone: string } | { email: string } {
  const s = raw.trim();
  if (s.includes("@")) {
    const email = z.email().max(200).safeParse(s.toLowerCase());
    if (email.success) return { email: email.data };
  } else {
    const phone = normalizePhone(s);
    if (phone) return { phone };
  }
  throw new AppError("err.contact");
}
const byContact = (c: ReturnType<typeof parseContact>) => ("phone" in c ? eq(users.phone, c.phone) : eq(users.email, c.email));

const checkPassword = (p: string) => {
  if (p.length < 8) throw new AppError("err.passwordShort");
  if (p.length > 200) throw new AppError("err.passwordLong");
};

export async function register(db: Db, input: { name: string; contact: string; password: string }, sender: string) {
  const name = cleanText(input.name);
  if (name.length < 2 || name.length > 80) throw new AppError("err.name");
  const contact = parseContact(input.contact);
  checkPassword(input.password);
  // Counted only for a complete form, and high because mobile networks put many people behind one address.
  await limit(db, `register:${sender}`, 100, 24 * HOUR);
  const [user] = await db.insert(users).values({ name, ...contact, passwordHash: await hashPassword(input.password) })
    .onConflictDoNothing().returning();
  if (!user) throw new AppError("err.contactTaken");
  return user;
}

let decoy: Promise<string> | undefined;
export async function signIn(db: Db, input: { contact: string; password: string }, sender: string) {
  const contact = parseContact(input.contact);
  const who = "phone" in contact ? contact.phone : contact.email;
  await limit(db, `signin:${sender}`, 300, HOUR);
  // Per person and address, so a stranger who knows a caretaker's number cannot lock them out. The second is for many addresses at once.
  await limit(db, `signin:${sender}:${who}`, 10, HOUR / 4);
  await limit(db, `signin:${who}`, 100, HOUR);
  const [user] = await db.select().from(users).where(byContact(contact));
  // Do the same work when the account does not exist, so timing does not reveal which numbers are registered.
  const ok = await verifyPassword(input.password.slice(0, 200), user?.passwordHash ?? (await (decoy ??= hashPassword("decoy"))));
  if (!user || !ok) throw new AppError("err.signIn");
  return user;
}

export async function createSession(db: Db, userId: string) {
  const token = newToken();
  await db.insert(sessions).values({ tokenHash: hashToken(token), userId, expiresAt: new Date(Date.now() + SESSION_MS) });
  return token;
}
export async function sessionUser(db: Db, token: string): Promise<User | null> {
  const [row] = await db.select({ user: users }).from(sessions).innerJoin(users, eq(users.id, sessions.userId))
    .where(and(eq(sessions.tokenHash, hashToken(token)), gt(sessions.expiresAt, new Date())));
  return row?.user ?? null;
}
export const endSession = (db: Db, token: string) => db.delete(sessions).where(eq(sessions.tokenHash, hashToken(token)));

/** There is no SMS or email sending in V1, so a moderator makes the link and sends it to the person. */
export async function createResetLink(db: Db, moderator: User, contact: string) {
  if (moderator.role !== "moderator") throw new AppError("err.notAllowed");
  const [user] = await db.select().from(users).where(byContact(parseContact(contact)));
  if (!user) throw new AppError("err.noAccount");
  // A moderator's password is reset from the command line only, so one moderator cannot take over another.
  if (user.role === "moderator") throw new AppError("err.notAllowed");
  return issueReset(db, user.id, moderator.id);
}
export async function issueReset(db: Db, userId: string, createdBy: string | null) {
  const token = newToken();
  await db.delete(passwordResets).where(eq(passwordResets.userId, userId));
  await db.insert(passwordResets).values({ tokenHash: hashToken(token), userId, createdBy, expiresAt: new Date(Date.now() + 24 * HOUR) });
  return token;
}
const openReset = (token: string) =>
  and(eq(passwordResets.tokenHash, hashToken(token)), isNull(passwordResets.usedAt), gt(passwordResets.expiresAt, new Date()));
export const resetIsOpen = async (db: Db, token: string) => (await db.select({ u: passwordResets.userId }).from(passwordResets).where(openReset(token))).length > 0;
export async function resetPassword(db: Db, token: string, password: string, sender: string) {
  checkPassword(password);
  await limit(db, `reset:${sender}`, 60, HOUR);
  // Hashing is slow on purpose, so it is not done for a made-up link.
  if (!(await resetIsOpen(db, token))) throw new AppError("err.resetGone");
  const passwordHash = await hashPassword(password);
  return db.transaction(async (tx) => {
    const [used] = await tx.update(passwordResets).set({ usedAt: new Date() }).where(openReset(token)).returning({ userId: passwordResets.userId });
    if (!used) throw new AppError("err.resetGone");
    await tx.update(users).set({ passwordHash }).where(eq(users.id, used.userId));
    await tx.delete(sessions).where(eq(sessions.userId, used.userId));
    return used.userId;
  });
}
