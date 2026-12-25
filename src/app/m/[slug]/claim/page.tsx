import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { Narrow } from "@/components/narrow";
import { AuthForm, ClaimForm } from "@/components/small-forms";
import { getDb } from "@/db";
import { nameIn } from "@/i18n";
import { getT } from "@/i18n/server";
import { isClaimed, mosqueBySlug } from "@/server/mosques";
import { placeText } from "@/lib/urdu-places";
import { getUser } from "@/server/session";

export async function generateMetadata(): Promise<Metadata> { return { title: (await getT()).t("m.claim"), robots: { index: false } }; }
export default async function Claim({ params }: PageProps<"/m/[slug]/claim">) {
  const db = await getDb(), m = await mosqueBySlug(db, decodeURIComponent((await params).slug));
  if (!m) notFound();
  if (await isClaimed(db, m.id)) redirect(`/m/${m.slug}`);
  const [{ t, lang }, user] = await Promise.all([getT(), getUser()]);
  return (
    <Narrow title={t("claim.title", { name: nameIn(lang, m) })} intro={<>{placeText(lang, m.area, m.town)}<br />{t(user ? "claim.intro" : "claim.signIn")}</>}>
      {user ? <ClaimForm mosqueId={m.id} /> : <AuthForm next={`/m/${m.slug}/claim`} startWith="register" />}
    </Narrow>
  );
}
