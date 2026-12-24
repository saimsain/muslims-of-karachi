"use client";
import { createContext, useContext, useMemo } from "react";
import { type Key, type Lang, type T, translator } from ".";

const Ctx = createContext<{ lang: Lang; t: T } | null>(null);
/** Only the reader's own language is sent to the browser. */
export function LangProvider({ lang, dict, children }: { lang: Lang; dict: Record<Key, string>; children: React.ReactNode }) {
  const value = useMemo(() => ({ lang, t: translator(dict) }), [lang, dict]);
  return <Ctx value={value}>{children}</Ctx>;
}
export function useLang() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useLang outside LangProvider");
  return v;
}
