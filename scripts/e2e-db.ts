// Builds a fresh database for the browser tests: real seed data plus one moderator.
import { rmSync } from "node:fs";
import { connectEmbedded } from "../src/db/connect";
import { users } from "../src/db/schema";
import { refreshAreas, seedMosques } from "../src/db/seed";
import { hashPassword } from "../src/server/crypto";
rmSync(".data-e2e", { recursive: true, force: true });
const { db, close } = await connectEmbedded(".data-e2e/pg");
await seedMosques(db);
await refreshAreas(db);
await db.insert(users).values({ name: "Test Moderator", phone: "+923009990000", role: "moderator", passwordHash: await hashPassword("moderator-test") });
await close();
