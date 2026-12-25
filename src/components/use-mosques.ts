"use client";
import { startTransition, useCallback, useEffect, useState } from "react";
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
  /** Last time's copy is showing and today's did not come. */
  const [old, setOld] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const ctl = new AbortController();
    let gone = false, shown = false, fresh = false, tag: string | null = null;
    const before = kept().then(async (r) => {
      if (!r) return;
      const list = await r.json() as Listing[];
      if (gone || fresh) return;
      shown = true; tag = r.headers.get("etag"); setAll(list);
    }).catch(() => {});
    // With something to read there is no hurry: say it is old, and let today's arrive when it can.
    const timer = setTimeout(() => { if (shown) setOld(true); else ctl.abort(); }, PATIENCE);
    fetch(LIST, { signal: ctl.signal }).then(async (r) => {
      clearTimeout(timer);
      if (!r.ok) throw new Error(String(r.status));
      // The same list again: nothing to redraw.
      if (shown && tag && r.headers.get("etag") === tag) return void (gone || setOld(false));
      const list = await r.json() as Listing[];
      if (gone) return;
      fresh = true;
      startTransition(() => { setAll(list); setOld(false); setFailed(false); });
    }).catch(async () => { clearTimeout(timer); await before; if (!gone) (shown ? setOld : setFailed)(true); });
    return () => { gone = true; clearTimeout(timer); ctl.abort(); };
  }, [attempt]);
  const retry = useCallback(() => { setFailed(false); setOld(false); setAttempt((a) => a + 1); }, []);
  useEffect(() => {
    if (!failed && !old) return;
    window.addEventListener("online", retry);
    return () => window.removeEventListener("online", retry);
  }, [failed, old, retry]);
  return { all, failed, old, retry };
}
