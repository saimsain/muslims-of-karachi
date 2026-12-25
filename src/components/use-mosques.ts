"use client";
import { useCallback, useEffect, useState } from "react";
import type { Listing } from "@/lib/listing";

const LIST = "/api/mosques";
/** How long to wait for the list to start arriving. Once it has begun it may take as long as it needs. */
const PATIENCE = 20_000;
/** The copy this phone kept from last time. Storage can be switched off, and then there is none. */
const kept = async (): Promise<Response | undefined> => { try { return await caches.match(LIST); } catch { return undefined; } };

/** The public list, with an honest answer to whether it has arrived. Last time's copy shows at once and today's takes its place. */
export function useMosques() {
  const [all, setAll] = useState<Listing[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const ctl = new AbortController();
    let gone = false, shown = false, fresh = false, tag: string | null = null;
    const old = kept().then(async (r) => {
      if (!r) return;
      const list = await r.json() as Listing[];
      if (gone || fresh) return;
      shown = true; tag = r.headers.get("etag"); setAll(list);
    }).catch(() => {});
    const timer = setTimeout(() => ctl.abort(), PATIENCE);
    fetch(LIST, { signal: ctl.signal }).then(async (r) => {
      clearTimeout(timer);
      if (!r.ok) throw new Error(String(r.status));
      // The same list again: nothing to redraw.
      if (shown && tag && r.headers.get("etag") === tag) return;
      const list = await r.json() as Listing[];
      if (gone) return;
      fresh = true; setAll(list);
    }).catch(async () => { await old; if (!gone && !shown) setFailed(true); });
    return () => { gone = true; clearTimeout(timer); ctl.abort(); };
  }, [attempt]);
  const retry = useCallback(() => { setFailed(false); setAttempt((a) => a + 1); }, []);
  return { all, failed, retry };
}
