import { mkdirSync } from "node:fs";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import * as schema from "./schema";
import { seedMosques } from "./seed";
import { databaseOptions, databaseUrl } from "./settings";

export type Db = PgDatabase<PgQueryResultHKT, typeof schema>;

export async function connectPostgres(url: string) {
  const [{ drizzle }, { Pool }] = await Promise.all([import("drizzle-orm/node-postgres"), import("pg")]);
  const pool = new Pool(databaseOptions(url));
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
  const url = databaseUrl();
  if (url) return (await connectPostgres(url)).db;
  if (process.env.NODE_ENV === "production" && process.env.ALLOW_EMBEDDED_DB !== "1") {
    throw new Error("DATABASE_URL is not set. The embedded database is for local work only.");
  }
  const { db } = await connectEmbedded(process.env.EMBEDDED_DB_DIR ?? ".data/pg");
  await seedMosques(db);
  return db;
}
