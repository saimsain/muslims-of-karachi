import { unstable_isUnrecognizedActionError, unstable_rethrow } from "next/navigation";
import type { Result } from "@/server/actions";

/** Runs a server action. A lost connection becomes a message beside the button instead of a page that forgets what was typed. */
export async function attempt<T>(work: () => Promise<Result<T>>): Promise<Result<T>> {
  try {
    return await work();
  } catch (err) {
    unstable_rethrow(err);
    console.warn(err);
    // The site changed since this page was opened, so its buttons no longer match the server. Trying again cannot help.
    if (unstable_isUnrecognizedActionError(err)) return { ok: false, err: "err.updated" };
    return { ok: false, err: err instanceof TypeError || !navigator.onLine ? "err.offline" : "err.generic" };
  }
}
