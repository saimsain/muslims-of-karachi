import { eq } from "drizzle-orm";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { randomBytes } from "node:crypto";
import { expect } from "vitest";
import { connectEmbedded, connectPostgres, type Db } from "@/db/connect";
import { mosques, users, type Mosque } from "@/db/schema";
import { AppError } from "@/server/errors";

/** A new empty database. In memory, or on a real server when TEST_DATABASE_URL is set, where simultaneous use is truly simultaneous. */
export async function testDb(): Promise<Db> {
  const server = process.env.TEST_DATABASE_URL;
  if (!server) return (await connectEmbedded()).db;
  const name = `test_${randomBytes(6).toString("hex")}`, admin = await connectPostgres(server);
  await admin.raw.execute(`create database ${name}`);
  await admin.close();
  const url = new URL(server);
  url.pathname = `/${name}`;
  const pg = await connectPostgres(url.toString());
  await migrate(pg.raw, { migrationsFolder: "drizzle" });
  return pg.db;
}
let n = 0;
export async function addUser(db: Db, role: "member" | "moderator" = "member") {
  n++;
  const [u] = await db.insert(users).values({ name: `Person ${n}`, phone: `+92300${String(1000000 + n)}`, passwordHash: "x", role }).returning();
  return u!;
}
export async function addMosque(db: Db, over: Partial<typeof mosques.$inferInsert> = {}) {
  n++;
  const [m] = await db.insert(mosques).values({ slug: `m-${n}`, nameEn: `Mosque ${n}`, latitude: 24.92, longitude: 67.09, area: "Gulshan", town: "Gulshan-e-Iqbal", ...over }).returning();
  return m!;
}
export const load = async (db: Db, id: string): Promise<Mosque> => (await db.select().from(mosques).where(eq(mosques.id, id)))[0]!;
export const fails = (work: Promise<unknown>, key: string) => expect(work).rejects.toSatisfy((e) => e instanceof AppError && e.key === key, `expected ${key}`);
export const CLAIM = { position: "Imam", contactPhone: "0300 1234567", evidence: "Call the committee office" };
