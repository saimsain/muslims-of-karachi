"use client";
import { useEffect, useState } from "react";
/** The time, starting from the server's so the first paint matches, then kept current. */
export function useNow(initial: string) {
  const [now, setNow] = useState(() => new Date(initial));
  useEffect(() => {
    const tick = () => setNow(new Date());
    const first = setTimeout(tick, 0), every = setInterval(tick, 20_000);
    document.addEventListener("visibilitychange", tick);
    return () => { clearTimeout(first); clearInterval(every); document.removeEventListener("visibilitychange", tick); };
  }, []);
  return now;
}
