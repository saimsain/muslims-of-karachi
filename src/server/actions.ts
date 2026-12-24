"use server";
import { revalidatePath } from "next/cache";
import { clearMosqueList } from "./list-cache";
import { cookies, headers } from "next/headers";
import { getDb } from "@/db";
import { LANG_COOKIE, type Key } from "@/i18n";
import { getT } from "@/i18n/server";
import * as accounts from "./accounts";
import { AppError } from "./errors";
import { mailReady, resetMail, sendMail } from "./mail";
import * as m from "./mosques";
import { PHOTO_MAX_BYTES, readPhoto } from "./photo";
import { getSender, getUser, startSession, stopSession } from "./session";

export type Result<T = undefined> = { ok: true; data: T } | { ok: false; err: Key };

/** For work that changes what the site shows. */
const run = <T,>(work: () => Promise<T>) => answer(async () => {
  const data = await work();
  clearMosqueList();
  revalidatePath("/", "layout");
  return data;
});
async function answer<T>(work: () => Promise<T>): Promise<Result<T>> {
  try {
    return { ok: true, data: await work() };
  } catch (err) {
    if (err instanceof AppError) return { ok: false, err: err.key };
    console.error(err);
    return { ok: false, err: "err.generic" };
  }
}
const str = (v: unknown, max = 2000) => {
  if (typeof v !== "string" || v.length > max) throw new AppError("err.invalid");
  return v;
};
const id = (v: unknown) => {
  if (typeof v !== "string" || !/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(v)) throw new AppError("err.notFound");
  return v;
};
const me = async () => {
  const user = await getUser();
  if (!user) throw new AppError("err.signInFirst");
  return user;
};
/** A field people cannot see. Only form-filling bots put anything in it. */
const isBot = (trap: unknown) => typeof trap === "string" && trap !== "";
type ClaimForm = { position: string; contactPhone: string; evidence: string };
const claimForm = (c: ClaimForm) => ({ position: str(c?.position), contactPhone: str(c?.contactPhone), evidence: str(c?.evidence, 4000) });

// ---------- anyone ----------
export async function setLang(lang: string) {
  (await cookies()).set(LANG_COOKIE, lang === "ur" ? "ur" : "en", { path: "/", maxAge: 31_536_000, sameSite: "lax" });
}
export const reportMosque = async (mosqueId: string, reason: string, note: string, trap: string) => run(async () => {
  if (isBot(trap)) return;
  await m.reportMosque(await getDb(), id(mosqueId), str(reason), str(note), await getSender());
});
export const confirmTimes = async (mosqueId: string, seen: string) => run(async () => m.confirmTimes(await getDb(), id(mosqueId), str(seen), await getSender()));

// ---------- anyone with an account ----------
export const suggestEdit = async (mosqueId: string, changes: unknown, note: string, trap: string) => run(async () => {
  if (isBot(trap)) return;
  await m.suggestEdit(await getDb(), await me(), id(mosqueId), changes, str(note));
});
export const submitMosque = async (fields: unknown, claim: ClaimForm | null, trap: string) => run(async () => {
  if (isBot(trap)) return;
  await m.submitMosque(await getDb(), await me(), fields, claim ? claimForm(claim) : null);
});

/** Only fills in the form. What comes back is sent for checking like any other correction. */
export const readTimesPhoto = async (form: FormData) => answer(async () => {
  const user = await me();
  const photo = form instanceof FormData ? form.get("photo") : null;
  if (!(photo instanceof File) || photo.size > PHOTO_MAX_BYTES) throw new AppError("err.photoFile");
  return readPhoto(await getDb(), user.id, await getSender(), new Uint8Array(await photo.arrayBuffer()), (await headers()).get("x-vercel-ip-country"));
});

// ---------- accounts ----------
export const register = async (name: string, contact: string, password: string) => run(async () => {
  const db = await getDb();
  const user = await accounts.register(db, { name: str(name), contact: str(contact), password: str(password) }, await getSender());
  await startSession(user.id);
});
export const signIn = async (contact: string, password: string) => run(async () => {
  const db = await getDb();
  const user = await accounts.signIn(db, { contact: str(contact), password: str(password) }, await getSender());
  await accounts.cleanUp(db);
  await startSession(user.id);
});
export const signOut = async () => run(stopSession);
export const requestReset = async (contact: string) => run(async () => {
  const { lang } = await getT();
  return accounts.requestReset(await getDb(), str(contact), await getSender(), mailReady() ? (user, token) => sendMail(resetMail(lang, user.email, token)) : null);
});
export const resetPassword = async (token: string, password: string) => run(async () => {
  await startSession(await accounts.resetPassword(await getDb(), str(token), str(password), await getSender()));
});

// ---------- caretakers ----------
export const claimMosque = async (mosqueId: string, form: ClaimForm) => run(async () => m.claimMosque(await getDb(), await me(), id(mosqueId), claimForm(form)));
export const editMosque = async (mosqueId: string, changes: unknown) => run(async () => m.editOwnMosque(await getDb(), await me(), id(mosqueId), changes));
export const createInvite = async (mosqueId: string, target: { slug: string } | { newName: string }) => run(async () => {
  const db = await getDb(), user = await me();
  if (!("slug" in target)) return m.createInvite(db, user, id(mosqueId), { newName: str(target.newName) });
  const other = await m.mosqueBySlug(db, str(target.slug, 200));
  if (!other) throw new AppError("err.notFound");
  return m.createInvite(db, user, id(mosqueId), { mosqueId: other.id });
});
export const cancelInvite = async (mosqueId: string, inviteId: string) => run(async () => m.cancelInvite(await getDb(), await me(), id(mosqueId), id(inviteId)));
export const acceptInvite = async (token: string, fields: unknown) => run(async () => m.acceptInvite(await getDb(), await me(), str(token), fields));
export const decideSuggestion = async (suggestionId: string, approve: boolean) => run(async () => m.decideSuggestion(await getDb(), await me(), id(suggestionId), approve === true));

// ---------- moderators (each function checks the role itself) ----------
export const decideClaim = async (claimId: string, approve: boolean) => run(async () => m.decideClaim(await getDb(), await me(), id(claimId), approve === true));
export const setMosqueStatus = async (mosqueId: string, status: "published" | "hidden") => run(async () => {
  if (status !== "published" && status !== "hidden") throw new AppError("err.invalid");
  await m.setStatus(await getDb(), await me(), id(mosqueId), status);
});
export const revokeMosque = async (mosqueId: string, restore: boolean) => run(async () => m.revokeMosque(await getDb(), await me(), id(mosqueId), restore === true));
export const clearReview = async (mosqueId: string) => run(async () => m.clearReview(await getDb(), await me(), id(mosqueId)));
export const setRamadan = async (on: boolean) => run(async () => m.setRamadan(await getDb(), await me(), on === true));
export const makeResetLink = async (contact: string) => run(async () => accounts.createResetLink(await getDb(), await me(), str(contact)));
