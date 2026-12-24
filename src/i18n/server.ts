import "server-only";
import { cookies } from "next/headers";
import { cache } from "react";
import { dictionaries, LANG_COOKIE, type Lang, translator } from ".";

export const getLang = cache(async (): Promise<Lang> => ((await cookies()).get(LANG_COOKIE)?.value === "ur" ? "ur" : "en"));
export const getT = cache(async () => {
  const lang = await getLang();
  return { lang, t: translator(dictionaries[lang]) };
});
