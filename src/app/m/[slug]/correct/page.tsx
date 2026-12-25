import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { MosqueForm } from "@/components/mosque-form";
import { Narrow } from "@/components/narrow";
import { AuthForm } from "@/components/small-forms";
import { getDb } from "@/db";
import { nameIn } from "@/i18n";
import { getT } from "@/i18n/server";
import { toEditable } from "@/lib/editable";
import { isClaimed, mosqueBySlug } from "@/server/mosques";
import { placeText } from "@/lib/urdu-places";
import { getUser } from "@/server/session";

export async function generateMetadata(): Promise<Metadata> { return { title: (await getT()).t("suggest.title"), robots: { index: false } }; }
export default async function Correct({ params }: PageProps<"/m/[slug]/correct">) {
  const db = await getDb(), m = await mosqueBySlug(db, decodeURIComponent((await params).slug));
  if (!m) notFound();
  const [{ t, lang }, user] = await Promise.all([getT(), getUser()]);
  const who = t((await isClaimed(db, m.id)) ? "suggest.whoAdmin" : "suggest.whoMod");
  return <Narrow title={t("suggest.title")} intro={<><b className="text-ink">{[nameIn(lang, m), placeText(lang, m.area)].filter(Boolean).join(", ")}</b><br />{user ? t("suggest.intro", { who }) : t("suggest.signIn")}</>}>
    {user ? <MosqueForm mosqueId={m.id} initial={toEditable(m)} mode="suggest" back={`/m/${m.slug}`} /> : <AuthForm next={`/m/${m.slug}/correct`} startWith="register" />}
  </Narrow>;
}
