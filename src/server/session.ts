import "server-only";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { getDb } from "@/db";
import { createSession, endSession, SESSION_DAYS, sessionUser } from "./accounts";
import { visitorAddress } from "./address";
import { senderHash } from "./crypto";

const COOKIE = "session";
/** The signed-in person, read from the database on every request. */
export const getUser = cache(async () => {
  const token = (await cookies()).get(COOKIE)?.value;
  return token ? sessionUser(await getDb(), token) : null;
});
export async function requireUser(next: string) {
  return (await getUser()) ?? redirect(`/sign-in?next=${encodeURIComponent(next)}`);
}
export async function startSession(userId: string) {
  const token = await createSession(await getDb(), userId);
  (await cookies()).set(COOKIE, token, {
    httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: SESSION_DAYS * 86_400,
  });
}
export async function stopSession() {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (token) await endSession(await getDb(), token);
  jar.delete(COOKIE);
}
/** Identifies a visitor for rate limits only. */
export async function getSender() {
  const h = await headers();
  return senderHash(visitorAddress((name) => h.get(name)));
}
/** Only paths on this site are allowed as somewhere to go after signing in. */
export const safeNext = (next: unknown) =>
  typeof next === "string" && /^\/(?![/\\])[^\\\s]*$/.test(next) ? next : "/my-mosque";
