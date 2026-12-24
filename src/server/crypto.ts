import { createHash, createHmac, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { appSecret } from "@/db/settings";

const N = 2 ** 15, R = 8, P = 1, LEN = 32;
const derive = (password: string, salt: Buffer, n: number, r: number, p: number, len: number) =>
  new Promise<Buffer>((ok, fail) =>
    scrypt(password.normalize("NFKC"), salt, len, { N: n, r, p, maxmem: 256 * n * r }, (e, k) => (e ? fail(e) : ok(k))));

export async function hashPassword(password: string) {
  const salt = randomBytes(16);
  const key = await derive(password, salt, N, R, P, LEN);
  return ["scrypt", N, R, P, salt.toString("base64url"), key.toString("base64url")].join("$");
}
export async function verifyPassword(password: string, stored: string) {
  const [kind, n, r, p, salt, key] = stored.split("$");
  if (kind !== "scrypt" || !salt || !key) return false;
  const want = Buffer.from(key, "base64url");
  const got = await derive(password, Buffer.from(salt, "base64url"), Number(n), Number(r), Number(p), want.length);
  return timingSafeEqual(want, got);
}
export const newToken = () => randomBytes(32).toString("base64url");
export const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

function secret() {
  const s = appSecret();
  if (s) return s;
  if (process.env.NODE_ENV === "production") throw new Error("APP_SECRET must be set to a long random string");
  return "local-development-only-secret";
}
/** A keyed hash of a visitor's address: enough to limit abuse, not enough to identify anyone. */
export const senderHash = (ip: string) => createHmac("sha256", secret()).update(ip).digest("hex").slice(0, 32);
