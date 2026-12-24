"use client";
import { useCallback, useEffect, useState } from "react";
import type { Listing } from "@/lib/listing";

/** The public list, with an honest answer to whether it has arrived. */
export function useMosques() {
  const [all, setAll] = useState<Listing[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const ctl = new AbortController();
    fetch("/api/mosques", { signal: ctl.signal }).then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status))))).then(setAll)
      .catch(() => { if (!ctl.signal.aborted) setFailed(true); });
    return () => ctl.abort();
  }, [attempt]);
  const retry = useCallback(() => { setFailed(false); setAttempt((a) => a + 1); }, []);
  return { all, failed, retry };
}
