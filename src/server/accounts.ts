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
  const s = raw.replace(/[\u200e\u200f\u2066-\u2069]/g, "").trim(); // Direction marks come along when a number is copied from Urdu text.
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

/**
 * Somebody who forgot their password. An email account is sent a link, when the site can send email. A mobile number
 * cannot be, because SMS costs money, so that person writes to a moderator on WhatsApp from the same number.
 * The answer is the same whether or not the account exists.
 */
export async function requestReset(db: Db, contact: string, sender: string, send: ((user: User & { email: string }, token: string) => Promise<void>) | null): Promise<"email" | "whatsapp"> {
  const c = parseContact(contact);
  if (!("email" in c) || !send) return "whatsapp";
  // Whoever meets a limit is sent to WhatsApp instead, so a stranger's tries can never leave the owner without a way in.
  const room = (key: string, max: number, ms: number) => limit(db, key, max, ms).then(() => true, (err) => { if (err instanceof AppError) return false; throw err; });
  if (!(await room(`forgot:${sender}`, 30, HOUR)) || !(await room(`forgot:${sender}:${c.email}`, 4, HOUR)) || !(await room(`forgot:${c.email}`, 12, 24 * HOUR))) return "whatsapp";
  const [user] = await db.select().from(users).where(byContact(c));
  if (!user) return "email";
  // Mailboxes allow only so many messages a day, and nobody should be able to use them all up.
  if (!(await room(`forgot mail:${sender}`, 40, 24 * HOUR)) || !(await room("forgot mail", 300, 24 * HOUR))) return "whatsapp";
  try { await send({ ...user, email: c.email }, await issueReset(db, user.id, null, 1)); } catch (err) {
    console.error("The reset email was not sent", err);
    throw new AppError("err.mail");
  }
  return "email";
}
/** For people who have only a mobile number: a moderator makes the link and sends it to them. */
export async function createResetLink(db: Db, moderator: User, contact: string) {
  if (moderator.role !== "moderator") throw new AppError("err.notAllowed");
  const [user] = await db.select().from(users).where(byContact(parseContact(contact)));
  if (!user) throw new AppError("err.noAccount");
  // One moderator must not be able to take over another. They use the emailed link or the command line.
  if (user.role === "moderator") throw new AppError("err.notAllowed");
  return issueReset(db, user.id, moderator.id);
}
export async function issueReset(db: Db, userId: string, createdBy: string | null, hours = 24) {
  const token = newToken();
  // Links already sent keep working: anybody can ask for a new one, and that must not cancel the owner's.
  await db.delete(passwordResets).where(and(eq(passwordResets.userId, userId), lt(passwordResets.expiresAt, new Date())));
  await db.insert(passwordResets).values({ tokenHash: hashToken(token), userId, createdBy, expiresAt: new Date(Date.now() + hours * HOUR) });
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
    await tx.delete(passwordResets).where(eq(passwordResets.userId, used.userId));
    return used.userId;
  });
}
