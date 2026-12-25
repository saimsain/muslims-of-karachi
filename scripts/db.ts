// Command-line jobs that need the database: migrate, seed, setup (both), moderator <contact>, reset-link <contact>.
// Add --embedded to work on the database `npm run dev` made on this computer.
import nextEnv from "@next/env"; // An older-style package: Node cannot pick names out of it.
import { eq } from "drizzle-orm";
import { connectEmbedded, connectPostgres, type Db } from "../src/db/connect";
import { users } from "../src/db/schema";
import { databaseUrl } from "../src/db/settings";
import { refreshAreas, seedGooglePlaces, seedMosques } from "../src/db/seed";
import { issueReset, parseContact } from "../src/server/accounts";

nextEnv.loadEnvConfig(process.cwd(), process.env.NODE_ENV !== "production");
const args = process.argv.slice(2), embedded = args.includes("--embedded");
const [job, contact] = args.filter((a) => a !== "--embedded");
const url = databaseUrl();

async function open(): Promise<{ db: Db; close: () => Promise<void> }> {
  if (embedded) {
    console.log("Using the database on this computer. `npm run dev` must be stopped: only one program can open it.");
    return connectEmbedded(process.env.EMBEDDED_DB_DIR ?? ".data/pg");
  }
  if (!url) throw new Error("DATABASE_URL is not set. For the database on this computer, add --embedded.");
  const pg = await connectPostgres(url);
  if (job === "migrate" || job === "setup") {
    const { migrate } = await import("drizzle-orm/node-postgres/migrator");
    await migrate(pg.raw, { migrationsFolder: "drizzle" });
  }
  return pg;
}
async function find(db: Db) {
  if (!contact) throw new Error(`Usage: npm run ${job} -- <mobile number or email>`);
  const c = parseContact(contact);
  const [user] = await db.select().from(users).where("phone" in c ? eq(users.phone, c.phone) : eq(users.email, c.email));
  if (!user) throw new Error("No account uses that number or email. Make one on the site first.");
  return user;
}
const { db, close } = await open().catch((err: Error) => { console.error(err.message); process.exit(1); });
try {
  if (job === "migrate") console.log("Database is up to date.");
  else if (job === "seed" || job === "setup") console.log(`Added ${await seedMosques(db)} mosques and ${await seedGooglePlaces(db)} places already looked at. ${await refreshAreas(db)} neighbourhood names corrected.`);
  else if (job === "moderator") {
    const user = await find(db);
    await db.update(users).set({ role: "moderator" }).where(eq(users.id, user.id));
    console.log(`${user.name} is now a moderator.`);
  } else if (job === "reset-link") {
    const user = await find(db);
    console.log(`${process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000"}/reset/${await issueReset(db, user.id, null)}`);
  } else throw new Error("Jobs: migrate, seed, setup, moderator, reset-link");
} catch (err) {
  console.error(err instanceof Error ? err.message : err);
  process.exitCode = 1;
} finally { await close(); }
