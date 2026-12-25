import { and, asc, count, desc, eq, gt, ilike, inArray, isNull, ne, or, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { randomBytes } from "node:crypto";
import type { z } from "zod";
import type { Db } from "@/db/connect";
import { claims, confirmations, history, invites, memberships, mosques, sessions, suggestions, users, settings, type Mosque, type User } from "@/db/schema";
import { changesSchema, cleanText, detailSchema, IDENTITY_KEYS, mentionsSect, normalizePhone, onlyChanged, stable, type MosqueChanges } from "@/lib/mosque-fields";
import { hasTimes, type JamaatTimes, KARACHI, karachiDay, mergeTimes, SLOTS, timeProblems, type TimesPatch } from "@/lib/times";
import { placeOf } from "@/lib/places";
import { limit } from "./accounts";
import { hashToken, newToken } from "./crypto";
import { AppError } from "./errors";

const HOUR = 3_600_000, DAY = 24 * HOUR;
export const INVITE_DAYS = 30;
export const MAX_OPEN_INVITES = 5;
export const MAX_INVITED_PER_WEEK = 5;
const MAX_OPEN_SUGGESTIONS = 20;
export const REPORT_REASONS = ["closed", "wrongPlace", "duplicate", "notMosque", "other"] as const;

type Tx = Db;
const moderator = (u: User) => { if (u.role !== "moderator") throw new AppError("err.notAllowed"); };

// ---------- reading ----------
/**
 * The only columns the public ever sees. Who runs a mosque, who vouched for it and who sent a
 * correction are left out on purpose: add a column here only if it is safe for anyone to read.
 */
export const publicColumns = {
  id: mosques.id, slug: mosques.slug, nameEn: mosques.nameEn, nameUr: mosques.nameUr, address: mosques.address,
  area: mosques.area, town: mosques.town, latitude: mosques.latitude, longitude: mosques.longitude,
  isVerified: mosques.isVerified, phone: mosques.phone, website: mosques.website, times: mosques.times,
  timesSource: mosques.timesSource, timesUpdatedAt: mosques.timesUpdatedAt, timesConfirmedAt: mosques.timesConfirmedAt, timesDates: mosques.timesDates,
  holdsJumuah: mosques.holdsJumuah, womensSpace: mosques.womensSpace, womensNote: mosques.womensNote,
  parking: mosques.parking, wheelchair: mosques.wheelchair, jumuahLanguage: mosques.jumuahLanguage, notes: mosques.notes,
  fromOsm: sql<boolean>`${mosques.osmId} is not null`, unchecked: mosques.unchecked,
};
const published = eq(mosques.status, "published");
export type PublicMosque = Awaited<ReturnType<typeof listMosques>>[number];
export const listMosques = (db: Db) => db.select(publicColumns).from(mosques).where(published).orderBy(asc(mosques.slug));
/** What the home page opens with, so that something can be read before the whole list arrives: known times first, then the middle of the city. */
export const firstMosques = (db: Db) => {
  const x = sql`((${mosques.longitude} - ${KARACHI.lng}::float8) * ${Math.cos((KARACHI.lat * Math.PI) / 180)}::float8)`, y = sql`(${mosques.latitude} - ${KARACHI.lat}::float8)`;
  return db.select(publicColumns).from(mosques).where(published)
    .orderBy(sql`case when ${mosques.times} <> '{}'::jsonb then 0 else 1 end + case when ${mosques.isVerified} then 0 else 2 end`, sql`${x} * ${x} + ${y} * ${y}`).limit(30);
};
export const mosqueBySlug = async (db: Db, slug: string) =>
  (await db.select(publicColumns).from(mosques).where(and(eq(mosques.slug, slug), published)))[0] ?? null;
export const mosquesInTown = (db: Db, town: string) =>
  db.select(publicColumns).from(mosques).where(and(eq(mosques.town, town), published)).orderBy(asc(mosques.area), asc(mosques.nameEn));
/** The closest others, measured well enough for distances inside one city. */
export const nearbyMosques = (db: Db, m: { id: string; latitude: number; longitude: number }) => {
  const x = sql`((${mosques.longitude} - ${m.longitude}::float8) * ${Math.cos((m.latitude * Math.PI) / 180)}::float8)`, y = sql`(${mosques.latitude} - ${m.latitude}::float8)`;
  return db.select({ id: mosques.id, slug: mosques.slug, nameEn: mosques.nameEn, nameUr: mosques.nameUr, area: mosques.area, latitude: mosques.latitude, longitude: mosques.longitude })
    .from(mosques).where(and(published, ne(mosques.id, m.id))).orderBy(sql`${x} * ${x} + ${y} * ${y}`).limit(5);
};
export const townCounts = (db: Db) =>
  db.select({ town: mosques.town, n: count() }).from(mosques).where(published).groupBy(mosques.town).orderBy(asc(mosques.town));
export const isClaimed = async (db: Db, mosqueId: string) =>
  (await db.select({ m: memberships.mosqueId }).from(memberships).where(eq(memberships.mosqueId, mosqueId))).length > 0;
export const myMosques = (db: Db, userId: string) =>
  db.select({ mosque: mosques }).from(memberships).innerJoin(mosques, eq(mosques.id, memberships.mosqueId)).where(eq(memberships.userId, userId)).then((r) => r.map((x) => x.mosque));
export const myClaims = (db: Db, userId: string) =>
  db.select({ id: claims.id, status: claims.status, nameEn: mosques.nameEn, nameUr: mosques.nameUr, area: mosques.area, createdAt: claims.createdAt })
    .from(claims).innerJoin(mosques, eq(mosques.id, claims.mosqueId)).where(eq(claims.userId, userId)).orderBy(desc(claims.createdAt));

/** The caretaker's own mosque, locked for the rest of the transaction when `lock` is set. */
export async function ownMosque(db: Db, user: User, mosqueId: string, lock = false): Promise<Mosque> {
  // Lock first and look second: a revoke that finished while this waited must be seen.
  if (lock) await lockMosque(db, mosqueId);
  const [row] = await db.select({ mosque: mosques }).from(mosques)
    .innerJoin(memberships, and(eq(memberships.mosqueId, mosques.id), eq(memberships.userId, user.id))).where(eq(mosques.id, mosqueId));
  if (!row || row.mosque.status === "hidden") throw new AppError("err.notAllowed");
  return row.mosque;
}

// ---------- changing a listing ----------
async function lockMosque(tx: Tx, id: string): Promise<Mosque> {
  const [m] = await tx.select().from(mosques).where(eq(mosques.id, id)).for("update");
  if (!m) throw new AppError("err.notFound");
  return m;
}
const record = (tx: Tx, mosqueId: string, actorId: string | null, action: string, before: Record<string, unknown> = {}, after: Record<string, unknown> = {}, suggestedBy: string | null = null) =>
  tx.insert(history).values({ mosqueId, actorId, action, before, after, suggestedBy });

async function applyChanges(tx: Tx, m: Mosque, changes: MosqueChanges, actorId: string | null, action: string, source: "admin" | "community", suggestedBy: string | null = null) {
  const diff = onlyChanged(m, changes);
  const keys = Object.keys(diff) as (keyof Mosque)[];
  if (!keys.length) return;
  const extra: Partial<Mosque> = {};
  if (diff.times) {
    // Merged into the row as it is now, so a page opened an hour ago cannot undo a newer change to another prayer.
    const now = new Date(), patch = diff.times, times = mergeTimes(m.times, patch), any = hasTimes(times);
    const before = (m.timesConfirmedAt ?? m.timesUpdatedAt ?? now).toISOString();
    const timesDates = Object.fromEntries(SLOTS.filter((s) => times[s]).map((s) => [s, s in patch ? now.toISOString() : m.timesDates[s] ?? before]));
    Object.assign(extra, { times, timesDates, timesUpdatedAt: any ? now : null, timesConfirmedAt: null, timesSource: any ? source : null });
    await tx.delete(confirmations).where(eq(confirmations.mosqueId, m.id));
  }
  const nameEn = "nameEn" in diff ? diff.nameEn : m.nameEn, nameUr = "nameUr" in diff ? diff.nameUr : m.nameUr;
  if (!nameEn && !nameUr) throw new AppError("err.mosqueName");
  if (diff.latitude !== undefined || diff.longitude !== undefined) {
    const latitude = diff.latitude ?? m.latitude, longitude = diff.longitude ?? m.longitude;
    // Both halves of the pin, even when only one moved, so the history can show where it was.
    Object.assign(extra, { latitude, longitude, ...placeOf(latitude, longitude) });
  }
  const next = { ...diff, ...extra } as Partial<Mosque>;
  await tx.update(mosques).set({ ...next, updatedAt: new Date() }).where(eq(mosques.id, m.id));
  const touched = [...new Set([...keys, ...Object.keys(extra)])] as (keyof Mosque)[];
  await record(tx, m.id, actorId, action, Object.fromEntries(touched.map((k) => [k, m[k]])), next, suggestedBy);
}

const parse = <S extends z.ZodType>(schema: S, input: unknown): z.infer<S> => {
  const r = schema.safeParse(input);
  if (r.success) return r.data;
  const messages = r.error.issues.map((i) => i.message);
  throw new AppError(messages.includes("sect") ? "err.sect" : messages.includes("phone") ? "err.phone" : messages.includes("website") ? "err.website" : "err.invalid");
};
/** Judges only the times being set: an untouched winter time may sit outside today's range. */
const checkTimes = (patch?: TimesPatch) => {
  const set = Object.fromEntries(Object.entries(patch ?? {}).filter(([, v]) => v !== null)) as JamaatTimes;
  if (timeProblems(set, new Date()).length) throw new AppError("err.timeRange");
};

/** A caretaker's edit. Name and pin changes are held for a moderator; the rest is live at once. */
export async function editOwnMosque(db: Db, user: User, mosqueId: string, input: unknown): Promise<{ held: boolean }> {
  await limit(db, `edit:${user.id}`, 60, HOUR);
  const all = parse(changesSchema, input);
  return db.transaction(async (tx) => {
    const m = await ownMosque(tx, user, mosqueId, true);
    const changes = onlyChanged(m, all);
    checkTimes(changes.times);
    const identity = Object.fromEntries(Object.entries(changes).filter(([k]) => (IDENTITY_KEYS as string[]).includes(k))) as MosqueChanges;
    const details = Object.fromEntries(Object.entries(changes).filter(([k]) => !(IDENTITY_KEYS as string[]).includes(k)));
    await applyChanges(tx, m, parse(detailSchema, details), user.id, "edit", "admin");
    if (!Object.keys(identity).length) return { held: false };
    await replaceOwn(tx, m.id, `user:${user.id}`, identity);
    await tx.insert(suggestions).values({ mosqueId: m.id, kind: "edit", changes: identity, moderatorOnly: true, userId: user.id, senderHash: `user:${user.id}` });
    return { held: true };
  });
}

// ---------- help from the public ----------
async function openListing(db: Db, mosqueId: string) {
  const [m] = await db.select().from(mosques).where(and(eq(mosques.id, mosqueId), published));
  if (!m) throw new AppError("err.notFound");
  return m;
}
/** Reports are counted apart from corrections, so a pile of corrections can never stop somebody reporting a mosque. */
async function roomForSuggestion(db: Db, mosqueId: string, sender: string, kind: "edit" | "report") {
  await limit(db, `suggest:${sender}`, 40, HOUR);
  await limit(db, `${kind}:${sender}:${mosqueId}`, 4, DAY);
  const [open] = await db.select({ n: count() }).from(suggestions).where(and(eq(suggestions.mosqueId, mosqueId), eq(suggestions.status, "pending"), eq(suggestions.kind, kind)));
  if (open!.n >= MAX_OPEN_SUGGESTIONS) throw new AppError("err.queueFull");
}
/** Somebody correcting their own correction: the newer one replaces it. One that also covers other fields is left alone. */
async function replaceOwn(db: Db | Tx, mosqueId: string, sender: string, changes: MosqueChanges) {
  const parts = (c: MosqueChanges) => [...Object.keys(c), ...Object.keys(c.times ?? {}).map((s) => `times.${s}`)];
  const now = new Set(parts(changes));
  const mine = await db.select({ id: suggestions.id, changes: suggestions.changes }).from(suggestions)
    .where(and(eq(suggestions.mosqueId, mosqueId), eq(suggestions.status, "pending"), eq(suggestions.kind, "edit"), eq(suggestions.senderHash, sender)));
  const replaced = mine.filter((s) => parts(s.changes).every((k) => now.has(k))).map((s) => s.id);
  if (replaced.length) await db.update(suggestions).set({ status: "closed", decidedAt: new Date() }).where(and(inArray(suggestions.id, replaced), eq(suggestions.status, "pending")));
}
export async function suggestEdit(db: Db, user: User, mosqueId: string, input: unknown, note: string) {
  const sender = `user:${user.id}`;
  const m = await openListing(db, mosqueId);
  const changes = onlyChanged(m, parse(changesSchema, input));
  if (!Object.keys(changes).length) throw new AppError("err.noChange");
  checkTimes(changes.times);
  await roomForSuggestion(db, mosqueId, sender, "edit");
  await replaceOwn(db, mosqueId, sender, changes);
  const identity = IDENTITY_KEYS.some((k) => k in changes);
  await db.insert(suggestions).values({ mosqueId, kind: "edit", changes, note: cleanText(note).slice(0, 500) || null, moderatorOnly: identity, userId: user.id, senderHash: sender });
}
export async function reportMosque(db: Db, mosqueId: string, reason: string, note: string, sender: string) {
  await openListing(db, mosqueId);
  if (!(REPORT_REASONS as readonly string[]).includes(reason)) throw new AppError("err.invalid");
  const text = cleanText(note).slice(0, 500);
  if (reason === "other" && text.length < 5) throw new AppError("err.noteNeeded");
  await roomForSuggestion(db, mosqueId, sender, "report");
  // A caretaker should not be the one who decides on a report that their listing is wrong.
  await db.insert(suggestions).values({ mosqueId, kind: "report", reason, note: text || null, moderatorOnly: true, senderHash: sender });
}
/** `seen` is `stable(times)` as this person's page showed them. A page left open must not confirm times it never showed. */
export async function confirmTimes(db: Db, mosqueId: string, seen: string, sender: string) {
  if (!hasTimes((await openListing(db, mosqueId)).times)) throw new AppError("err.noTimes");
  await limit(db, `confirm:${sender}`, 60, HOUR);
  await db.transaction(async (tx) => {
    const m = await lockMosque(tx, mosqueId);
    if (stable(m.times) !== seen) throw new AppError("err.timesChanged");
    const added = await tx.insert(confirmations).values({ mosqueId, senderHash: sender, day: karachiDay(new Date()) }).onConflictDoNothing().returning({ d: confirmations.day });
    if (!added.length) return;
    const now = new Date();
    await tx.update(mosques).set({ timesConfirmedAt: now, timesDates: Object.fromEntries(SLOTS.filter((s) => m.times[s]).map((s) => [s, now.toISOString()])) }).where(eq(mosques.id, m.id));
  });
}

/** Who a correction is from, when it comes from the monthly Google Maps check. */
export const GOOGLE = "google";
const newSlug = (nameEn: string | null, area: string | null) => {
  const base = [nameEn ?? "masjid", area].filter(Boolean).join(" ").toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60).replace(/-$/, "");
  return `${base || "masjid"}-${randomBytes(3).toString("hex")}`;
};
export async function insertPending(tx: Tx, input: { googleId?: string; nameEn?: string | null; nameUr?: string | null; latitude?: number; longitude?: number; address?: string | null }, actorId: string | null) {
  const { nameEn = null, nameUr = null, latitude, longitude, address = null, googleId } = input;
  if (!nameEn && !nameUr) throw new AppError("err.mosqueName");
  if (latitude === undefined || longitude === undefined) throw new AppError("err.pin");
  const place = placeOf(latitude, longitude);
  if (!place.town) throw new AppError("err.outside");
  const [m] = await tx.insert(mosques).values({ slug: newSlug(nameEn, place.area), nameEn, nameUr, latitude, longitude, address, googleId, unchecked: !!googleId, ...place, status: "pending" }).returning();
  await record(tx, m!.id, actorId, googleId ? "google" : "submitted");
  return m!;
}
const identityInput = changesSchema.pick({ nameEn: true, nameUr: true, latitude: true, longitude: true, address: true });

type ClaimInput = { position: string; contactPhone: string; evidence: string };
async function insertClaim(tx: Tx, user: User, mosqueId: string, input: ClaimInput) {
  const position = cleanText(input.position).slice(0, 80), evidence = cleanText(input.evidence).slice(0, 1000);
  const contactPhone = normalizePhone(input.contactPhone);
  if (position.length < 2) throw new AppError("err.position");
  if (!contactPhone) throw new AppError("err.phone");
  if (evidence.length < 10) throw new AppError("err.evidence");
  if (await isClaimed(tx, mosqueId)) throw new AppError("err.alreadyClaimed");
  const [row] = await tx.insert(claims).values({ mosqueId, userId: user.id, position, contactPhone, evidence }).onConflictDoNothing().returning({ id: claims.id });
  if (!row) throw new AppError("err.claimOpen");
}
export async function claimMosque(db: Db, user: User, mosqueId: string, input: ClaimInput) {
  await openListing(db, mosqueId);
  await limit(db, `claim:${user.id}`, 5, DAY);
  // Waits for an invite being accepted for the same mosque, so a claim cannot slip in behind it.
  await db.transaction(async (tx) => { await lockMosque(tx, mosqueId); await insertClaim(tx, user, mosqueId, input); });
}
/** Anyone can add a missing mosque. It stays private until a moderator publishes it. */
export async function submitMosque(db: Db, user: User, input: unknown, claim: ClaimInput | null) {
  const fields = parse(identityInput, input);
  await limit(db, `add:${user.id}`, 25, DAY);
  return db.transaction(async (tx) => {
    const m = await insertPending(tx, fields, user.id);
    if (claim) await insertClaim(tx, user, m.id, claim);
    return m.id;
  });
}

// ---------- invites ----------
/** Somebody else is already asking for this mosque, so a moderator decides between them, not an invite. */
const claimedByAnother = async (tx: Tx, mosqueId: string, userId: string) =>
  (await tx.select({ id: claims.id }).from(claims).where(and(eq(claims.mosqueId, mosqueId), eq(claims.status, "pending"), ne(claims.userId, userId))).limit(1)).length > 0;
const openInvite = () => and(isNull(invites.usedAt), isNull(invites.revokedAt), gt(invites.expiresAt, new Date()));

export async function createInvite(db: Db, user: User, mosqueId: string, target: { mosqueId: string } | { newName: string }) {
  await limit(db, `invite:${user.id}`, 20, DAY);
  return db.transaction(async (tx) => {
    const from = await ownMosque(tx, user, mosqueId, true);
    if (!from.isVerified || from.needsReview || from.status !== "published") throw new AppError("err.notVerified");
    const [open] = await tx.select({ n: count() }).from(invites).where(and(eq(invites.invitingMosqueId, from.id), openInvite()));
    if (open!.n >= MAX_OPEN_INVITES) throw new AppError("err.inviteLimit");
    let targetMosqueId: string | null = null, newName: string | null = null;
    if ("mosqueId" in target) {
      const m = await openListing(tx, target.mosqueId);
      if (m.id === from.id || (await isClaimed(tx, m.id))) throw new AppError("err.alreadyClaimed");
      if (await claimedByAnother(tx, m.id, user.id)) throw new AppError("err.claimPending");
      targetMosqueId = m.id;
    } else {
      newName = cleanText(target.newName).slice(0, 100);
      if (newName.length < 3) throw new AppError("err.mosqueName");
    }
    const token = newToken();
    await tx.insert(invites).values({ tokenHash: hashToken(token), invitingMosqueId: from.id, createdBy: user.id, targetMosqueId, newName, expiresAt: new Date(Date.now() + INVITE_DAYS * DAY) });
    return token;
  });
}
export const listInvites = (db: Db, mosqueId: string) =>
  db.select({
    id: invites.id, newName: invites.newName, nameEn: mosques.nameEn, nameUr: mosques.nameUr, area: mosques.area,
    expiresAt: invites.expiresAt, usedAt: invites.usedAt, revokedAt: invites.revokedAt, createdAt: invites.createdAt,
  }).from(invites).leftJoin(mosques, eq(mosques.id, invites.targetMosqueId)).where(eq(invites.invitingMosqueId, mosqueId)).orderBy(desc(invites.createdAt)).limit(30);
export async function cancelInvite(db: Db, user: User, mosqueId: string, inviteId: string) {
  await ownMosque(db, user, mosqueId);
  await db.update(invites).set({ revokedAt: new Date() }).where(and(eq(invites.id, inviteId), eq(invites.invitingMosqueId, mosqueId), openInvite()));
}
/** Looking at an invite never uses it up: WhatsApp opens links to draw previews. */
export async function readInvite(db: Db, token: string) {
  const [row] = await db.select().from(invites).innerJoin(mosques, eq(mosques.id, invites.invitingMosqueId)).where(and(eq(invites.tokenHash, hashToken(token)), openInvite()));
  if (!row || !row.mosques.isVerified || row.mosques.needsReview || row.mosques.status !== "published") return null;
  const target = row.invites.targetMosqueId ? await db.select(publicColumns).from(mosques).where(and(eq(mosques.id, row.invites.targetMosqueId), published)).then((r) => r[0] ?? null) : null;
  if (row.invites.targetMosqueId && (!target || (await isClaimed(db, target.id)))) return null;
  return { from: { nameEn: row.mosques.nameEn, nameUr: row.mosques.nameUr, area: row.mosques.area }, target, newName: row.invites.newName };
}
/**
 * Accepting for a listed mosque verifies it at once. A mosque that is not listed yet gets its caretaker
 * and its verification too, but stays off the map until a moderator has checked the name and the pin.
 * Vouching is for other people: nobody can accept an invite from the mosque they run themselves.
 */
export async function acceptInvite(db: Db, user: User, token: string, input: unknown): Promise<{ mosqueId: string; live: boolean }> {
  await limit(db, `accept:${user.id}`, 10, HOUR);
  return db.transaction(async (tx) => {
    const match = and(eq(invites.tokenHash, hashToken(token)), openInvite());
    const [invite] = await tx.select().from(invites).where(match);
    if (!invite) throw new AppError("err.inviteGone");
    // The inviting mosque is locked before the invite, in the same order as revoking does it.
    const from = await lockMosque(tx, invite.invitingMosqueId);
    if (!from.isVerified || from.needsReview || from.status !== "published") throw new AppError("err.inviteGone");
    const [runs] = await tx.select({ u: memberships.userId }).from(memberships).where(and(eq(memberships.mosqueId, from.id), eq(memberships.userId, user.id)));
    if (runs || invite.createdBy === user.id) throw new AppError("err.ownInvite");
    const [week] = await tx.select({ n: count() }).from(invites).where(and(eq(invites.invitingMosqueId, from.id), gt(invites.usedAt, new Date(Date.now() - 7 * DAY))));
    if (week!.n >= MAX_INVITED_PER_WEEK) throw new AppError("err.inviteWeek");
    const [used] = await tx.update(invites).set({ usedAt: new Date(), usedBy: user.id }).where(match).returning({ id: invites.id });
    if (!used) throw new AppError("err.inviteGone");
    let m: Mosque;
    if (invite.targetMosqueId) {
      m = await lockMosque(tx, invite.targetMosqueId);
      if (m.status !== "published") throw new AppError("err.inviteGone");
      if (await claimedByAnother(tx, m.id, user.id)) throw new AppError("err.claimPending");
    } else m = await insertPending(tx, parse(identityInput, input), user.id);
    await giveMosque(tx, m, user.id, "invite", from.id, user.id);
    return { mosqueId: m.id, live: m.status === "published" };
  });
}

/** Makes someone the caretaker. The unique index on memberships is what stops two people both winning. */
async function giveMosque(tx: Tx, m: Mosque, userId: string, via: "claim" | "invite", vouchedBy: string | null, actorId: string) {
  const [added] = await tx.insert(memberships).values({ mosqueId: m.id, userId }).onConflictDoNothing().returning({ m: memberships.mosqueId });
  if (!added) throw new AppError("err.alreadyClaimed");
  await tx.update(mosques).set({ isVerified: true, verifiedVia: via, verifiedAt: new Date(), vouchedBy, needsReview: false, updatedAt: new Date() }).where(eq(mosques.id, m.id));
  await tx.update(claims).set({ status: "closed", decidedAt: new Date() }).where(and(eq(claims.mosqueId, m.id), eq(claims.status, "pending"), ne(claims.userId, userId)));
  await tx.update(claims).set({ status: "approved", decidedAt: new Date(), decidedBy: actorId }).where(and(eq(claims.mosqueId, m.id), eq(claims.status, "pending"), eq(claims.userId, userId)));
  await tx.update(suggestions).set({ status: "closed", decidedAt: new Date() }).where(and(eq(suggestions.mosqueId, m.id), eq(suggestions.senderHash, GOOGLE), eq(suggestions.status, "pending")));
  // Record the listing as it stood, so revoking can put it back.
  await record(tx, m.id, actorId, `verified:${via}`, snapshot(m), { userId, vouchedBy });
}
const RESTORABLE = ["nameEn", "nameUr", "address", "area", "town", "latitude", "longitude", "phone", "website", "times", "timesSource", "timesUpdatedAt", "timesConfirmedAt", "timesDates", "holdsJumuah", "womensSpace", "womensNote", "parking", "wheelchair", "jumuahLanguage", "notes"] as const;
const snapshot = (m: Mosque) => Object.fromEntries(RESTORABLE.map((k) => [k, m[k]]));

// ---------- moderation ----------
export async function decideClaim(db: Db, mod: User, claimId: string, approve: boolean) {
  moderator(mod);
  await db.transaction(async (tx) => {
    const [found] = await tx.select().from(claims).where(eq(claims.id, claimId));
    if (!found) throw new AppError("err.alreadyDecided");
    if (found.userId === mod.id) throw new AppError("err.ownClaim");
    const m = await lockMosque(tx, found.mosqueId);
    const [claim] = await tx.select().from(claims).where(and(eq(claims.id, claimId), eq(claims.status, "pending"))).for("update");
    if (!claim) throw new AppError("err.alreadyDecided");
    if (!approve) {
      await tx.update(claims).set({ status: "rejected", decidedBy: mod.id, decidedAt: new Date() }).where(eq(claims.id, claimId));
      return;
    }
    if (m.status === "hidden") throw new AppError("err.notFound");
    if (m.status === "pending") await tx.update(mosques).set({ status: "published" }).where(eq(mosques.id, m.id));
    await giveMosque(tx, m, claim.userId, "claim", null, mod.id);
  });
}
/** Who may decide: a moderator always; the caretaker for ordinary corrections to their own mosque. */
export async function decideSuggestion(db: Db, user: User, suggestionId: string, approve: boolean) {
  await db.transaction(async (tx) => {
    const [found] = await tx.select().from(suggestions).where(eq(suggestions.id, suggestionId));
    if (!found) throw new AppError("err.notFound");
    if (user.role !== "moderator" && found.moderatorOnly) throw new AppError("err.notAllowed");
    const m = user.role === "moderator" ? await lockMosque(tx, found.mosqueId) : await ownMosque(tx, user, found.mosqueId, true);
    const [s] = await tx.update(suggestions).set({ status: approve ? "approved" : "rejected", decidedBy: user.id, decidedAt: new Date() })
      .where(and(eq(suggestions.id, suggestionId), eq(suggestions.status, "pending"))).returning();
    if (!s) throw new AppError("err.alreadyDecided");
    if (approve && s.kind === "edit") await applyChanges(tx, m, parse(changesSchema, s.changes), user.id, s.senderHash === GOOGLE ? "google pin" : "suggestion", "community", s.userId);
    if (approve && s.kind === "edit" && s.moderatorOnly && m.unchecked) await tx.update(mosques).set({ unchecked: false }).where(eq(mosques.id, m.id));
  });
}
export async function setStatus(db: Db, mod: User, mosqueId: string, status: "published" | "hidden") {
  moderator(mod);
  await db.transaction(async (tx) => {
    const m = await lockMosque(tx, mosqueId);
    if (m.status === status) return;
    await tx.update(mosques).set({ status, ...(status === "published" ? { unchecked: false } : {}), updatedAt: new Date() }).where(eq(mosques.id, m.id));
    if (status === "hidden") await tx.update(invites).set({ revokedAt: new Date() }).where(and(eq(invites.invitingMosqueId, m.id), openInvite()));
    await record(tx, m.id, mod.id, status, { status: m.status }, { status });
  });
}
/** Takes a mosque away from its caretaker and undoes what that caretaker could have done with it. */
export async function revokeMosque(db: Db, mod: User, mosqueId: string, restore: boolean) {
  moderator(mod);
  await db.transaction(async (tx) => {
    const m = await lockMosque(tx, mosqueId);
    const removed = await tx.delete(memberships).where(eq(memberships.mosqueId, m.id)).returning({ userId: memberships.userId });
    if (!removed.length && !m.isVerified) throw new AppError("err.notVerified");
    if (removed.length) await tx.delete(sessions).where(inArray(sessions.userId, removed.map((r) => r.userId)));
    await tx.update(invites).set({ revokedAt: new Date() }).where(and(eq(invites.invitingMosqueId, m.id), openInvite()));
    await tx.update(mosques).set({ needsReview: true }).where(eq(mosques.vouchedBy, m.id));
    const [given] = restore ? await tx.select().from(history).where(and(eq(history.mosqueId, m.id), sql`${history.action} like 'verified:%'`)).orderBy(desc(history.createdAt)).limit(1) : [];
    const old = (given?.before ?? {}) as Partial<Mosque>;
    const kept = Object.fromEntries(RESTORABLE.filter((k) => k in old).map((k) => [k, /At$/.test(k) && old[k] ? new Date(old[k] as string) : old[k]]));
    // The neighbourhood follows the pin, and its name may have been corrected since.
    const area = given && placeOf(old.latitude ?? m.latitude, old.longitude ?? m.longitude).area, back = area ? { ...kept, area } : kept;
    await tx.update(mosques).set({ ...back, isVerified: false, verifiedVia: null, verifiedAt: null, vouchedBy: null, needsReview: false, updatedAt: new Date() }).where(eq(mosques.id, m.id));
    if (restore) await tx.delete(confirmations).where(eq(confirmations.mosqueId, m.id));
    await record(tx, m.id, mod.id, "revoked", snapshot(m), back);
  });
}
export async function clearReview(db: Db, mod: User, mosqueId: string) {
  moderator(mod);
  await db.update(mosques).set({ needsReview: false }).where(eq(mosques.id, mosqueId));
  await record(db, mosqueId, mod.id, "review cleared");
}

const person = { name: users.name, phone: users.phone, email: users.email };
export const VERIFIED_SHOWN = 50;
/** What people sent in comes first, so a long list from Google can never hide it. */
export const QUEUE_SHOWN = 200;
/** `find` narrows the verified list, which grows without end, by mosque, place or caretaker. */
export async function moderationQueue(db: Db, mod: User, find = "") {
  moderator(mod);
  const voucher = alias(mosques, "voucher");
  const asPhone = normalizePhone(find); // Kept as +92..., typed as 0300...
  const like = `%${find.trim().replace(/[\\%_]/g, "\\$&")}%`;
  const listing = { id: mosques.id, slug: mosques.slug, nameEn: mosques.nameEn, nameUr: mosques.nameUr, area: mosques.area, town: mosques.town, latitude: mosques.latitude, longitude: mosques.longitude, status: mosques.status };
  const [openClaims, newMosques, openSuggestions, review, verified, hidden] = await Promise.all([
    db.select({ claim: claims, mosque: listing, person }).from(claims).innerJoin(mosques, eq(mosques.id, claims.mosqueId)).innerJoin(users, eq(users.id, claims.userId)).where(eq(claims.status, "pending")).orderBy(asc(claims.createdAt)).limit(100),
    db.select({ ...listing, isVerified: mosques.isVerified, address: mosques.address, googleId: mosques.googleId, person }).from(mosques)
      .leftJoin(history, and(eq(history.mosqueId, mosques.id), eq(history.action, "submitted"))).leftJoin(users, eq(users.id, history.actorId))
      .where(and(eq(mosques.status, "pending"), sql`not exists (select 1 from ${claims} where ${claims.mosqueId} = ${mosques.id} and ${claims.status} = 'pending')`)).orderBy(sql`${mosques.googleId} is not null`, asc(mosques.createdAt)).limit(QUEUE_SHOWN),
    db.select({ suggestion: suggestions, mosque: mosques, person, claimed: sql<boolean>`exists (select 1 from ${memberships} where ${memberships.mosqueId} = ${mosques.id})` })
      .from(suggestions).innerJoin(mosques, eq(mosques.id, suggestions.mosqueId)).leftJoin(users, eq(users.id, suggestions.userId)).where(eq(suggestions.status, "pending")).orderBy(sql`coalesce(${suggestions.senderHash}, '') = ${GOOGLE}`, asc(suggestions.createdAt)).limit(QUEUE_SHOWN),
    db.select(listing).from(mosques).where(eq(mosques.needsReview, true)).limit(100),
    db.select({ ...listing, via: mosques.verifiedVia, at: mosques.verifiedAt, voucher: { id: voucher.id, nameEn: voucher.nameEn, nameUr: voucher.nameUr, area: voucher.area, isVerified: voucher.isVerified }, person }).from(mosques)
      .leftJoin(memberships, eq(memberships.mosqueId, mosques.id)).leftJoin(users, eq(users.id, memberships.userId)).leftJoin(voucher, eq(voucher.id, mosques.vouchedBy))
      .where(and(eq(mosques.isVerified, true), find.trim() ? or(...[mosques.nameEn, mosques.nameUr, mosques.area, mosques.town, users.name, users.phone, users.email].map((c) => ilike(c, like)), asPhone ? eq(users.phone, asPhone) : undefined) : undefined))
      .orderBy(desc(mosques.verifiedAt)).limit(VERIFIED_SHOWN),
    db.select(listing).from(mosques).where(eq(mosques.status, "hidden")).orderBy(desc(mosques.updatedAt)).limit(100),
  ]);
  return { openClaims, newMosques, openSuggestions, review, verified, hidden };
}
export const EDITS_SHOWN = 50;
/** What changed on listings lately, who asked for it and who let it through. `find` narrows it like the verified list. */
export async function recentEdits(db: Db, mod: User, find = "") {
  moderator(mod);
  const author = alias(users, "author"), asPhone = normalizePhone(find), like = `%${find.trim().replace(/[\\%_]/g, "\\$&")}%`;
  // A caretaker's own edit, or a new mosque, has nobody between its author and the site.
  return db.select({ id: history.id, action: history.action, before: history.before, after: history.after, at: history.createdAt, mosque: { slug: mosques.slug, nameEn: mosques.nameEn, nameUr: mosques.nameUr, area: mosques.area, town: mosques.town, latitude: mosques.latitude, longitude: mosques.longitude, status: mosques.status },
    author: { name: author.name, phone: author.phone, email: author.email }, approver: { name: users.name } })
    .from(history).innerJoin(mosques, eq(mosques.id, history.mosqueId))
    .leftJoin(author, sql`${author.id} = case when ${history.action} in ('suggestion', 'google pin') then ${history.suggestedBy} else ${history.actorId} end`)
    .leftJoin(users, and(eq(users.id, history.actorId), inArray(history.action, ["suggestion", "google pin"])))
    .where(and(or(inArray(history.action, ["edit", "suggestion", "google pin", "submitted"]), and(eq(history.action, "revoked"), sql`${history.after}::text <> '{}'`)), find.trim() ? or(...[mosques.nameEn, mosques.nameUr, mosques.area, author.name, author.phone, author.email].map((c) => ilike(c, like)), asPhone ? eq(author.phone, asPhone) : undefined) : undefined))
    .orderBy(desc(history.createdAt)).limit(EDITS_SHOWN);
}
export const caretakerSuggestions = (db: Db, mosqueId: string) =>
  db.select({ id: suggestions.id, changes: suggestions.changes, note: suggestions.note, createdAt: suggestions.createdAt }).from(suggestions)
    .where(and(eq(suggestions.mosqueId, mosqueId), eq(suggestions.status, "pending"), eq(suggestions.moderatorOnly, false))).orderBy(asc(suggestions.createdAt)).limit(50);

/**
 * Whether it is Ramadan, and since when it has been so or not. Jamaat times change on both days.
 * Set by a moderator, because the days depend on the moon being sighted.
 */
export async function season(db: Db): Promise<{ ramadan: boolean; since: Date | null }> {
  const [row] = await db.select().from(settings).where(eq(settings.key, "ramadan"));
  const [state, since] = row?.value.split(" ") ?? [];
  return { ramadan: state === "on", since: since ? new Date(since) : null };
}
export async function setRamadan(db: Db, mod: User, on: boolean) {
  moderator(mod);
  if ((await season(db)).ramadan === on) return;
  // Somebody who confirmed this morning may confirm again tonight: it is a different season now.
  await db.delete(confirmations);
  const value = `${on ? "on" : "off"} ${new Date().toISOString()}`;
  await db.insert(settings).values({ key: "ramadan", value }).onConflictDoUpdate({ target: settings.key, set: { value } });
}
export { mentionsSect };
