import { en } from "./en";
import { ur } from "./ur";

export type Key = keyof typeof en;
export type Lang = "en" | "ur";
export const LANG_COOKIE = "lang";
export const dictionaries: Record<Lang, Record<Key, string>> = { en, ur };
export type T = (key: Key, vars?: Record<string, string | number>) => string;

export const translator = (dict: Record<Key, string>): T => (key, vars) =>
  dict[key].replace(/\{(\w+)\}/g, (whole, name: string) => (vars && name in vars ? String(vars[name]) : whole));

/** Names in the reader's language when we have them, in the other script when we do not. */
export const nameIn = (lang: Lang, m: { nameEn: string | null; nameUr: string | null }) =>
  (lang === "ur" ? m.nameUr ?? m.nameEn : m.nameEn ?? m.nameUr) ?? "";
