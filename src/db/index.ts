import "server-only";
import { connect, type Db } from "./connect";

// Kept on globalThis so hot reloads in development do not open the embedded database twice.
const store = globalThis as unknown as { __mosqueDb?: Promise<Db> };
export function getDb(): Promise<Db> {
  store.__mosqueDb ??= connect().catch((err) => {
    store.__mosqueDb = undefined;
    throw err;
  });
  return store.__mosqueDb;
}
