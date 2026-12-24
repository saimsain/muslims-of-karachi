import type { Lang } from "@/i18n";
type Named = { nameEn: string | null; nameUr: string | null };
/** The name in the reader's language, with the other script marked up so it is read and set correctly. */
export function MosqueName({ m, lang }: { m: Named; lang: Lang }) {
  const useUr = lang === "ur" ? !!m.nameUr : !m.nameEn;
  return <span lang={useUr ? "ur" : "en"} dir={useUr ? "rtl" : "ltr"}>{useUr ? m.nameUr : m.nameEn}</span>;
}
export function OtherName({ m, lang, className }: { m: Named; lang: Lang; className?: string }) {
  if (!m.nameEn || !m.nameUr) return null;
  const ur = lang === "en";
  return <p className={className}><span lang={ur ? "ur" : "en"} dir={ur ? "rtl" : "ltr"}>{ur ? m.nameUr : m.nameEn}</span></p>;
}
