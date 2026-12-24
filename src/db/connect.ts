import { mkdirSync } from "node:fs";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import * as schema from "./schema";
import { seedMosques } from "./seed";

export type Db = PgDatabase<PgQueryResultHKT, typeof schema>;

export async function connectPostgres(url: string) {
  const [{ drizzle }, { Pool }] = await Promise.all([import("drizzle-orm/node-postgres"), import("pg")]);
  // Hosts that sign their own certificates, such as Supabase, publish the one to trust. Some hosts store it on one line.
  const ca = process.env.DATABASE_CA?.replaceAll("\\n", "\n");
  const pool = new Pool({
    connectionString: url,
    max: Number(process.env.DATABASE_POOL ?? 10),
    connectionTimeoutMillis: 10_000,
    ssl: ca ? { ca } : process.env.DATABASE_SSL === "require" ? { rejectUnauthorized: process.env.DATABASE_SSL_NO_VERIFY !== "1" } : undefined,
  });
  // Without a listener, the database closing an idle connection would stop the whole server.
  pool.on("error", (err) => console.error("Idle database connection lost:", err.message));
  return { db: drizzle(pool, { schema }) as unknown as Db, raw: drizzle(pool, { schema }), close: () => pool.end() };
}

/** Embedded Postgres. `dir` undefined keeps it in memory, which the tests use. */
export async function connectEmbedded(dir?: string) {
  const [{ drizzle }, { PGlite }, { migrate }] = await Promise.all([
    import("drizzle-orm/pglite"), import("@electric-sql/pglite"), import("drizzle-orm/pglite/migrator"),
  ]);
  if (dir) mkdirSync(dir, { recursive: true });
  const client = new PGlite(dir);
  const db = drizzle(client, { schema });
  await migrate(db, { migrationsFolder: "drizzle" });
  return { db: db as unknown as Db, close: () => client.close() };
}

export async function connect(): Promise<Db> {
  const url = process.env.DATABASE_URL;
  if (url) return (await connectPostgres(url)).db;
  if (process.env.NODE_ENV === "production" && process.env.ALLOW_EMBEDDED_DB !== "1") {
    throw new Error("DATABASE_URL is not set. The embedded database is for local work only.");
  }
  const { db } = await connectEmbedded(process.env.EMBEDDED_DB_DIR ?? ".data/pg");
  await seedMosques(db);
  return db;
}
