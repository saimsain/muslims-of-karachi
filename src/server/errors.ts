import type { Key } from "@/i18n";

/** An expected failure with a message the visitor can act on. Anything else is a bug. */
export class AppError extends Error {
  constructor(readonly key: Extract<Key, `err.${string}`>) { super(key); }
}
