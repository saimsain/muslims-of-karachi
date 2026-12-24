import type { Metadata } from "next";
import Link from "next/link";
import { Narrow } from "@/components/narrow";
import { AcceptInvite, AuthForm } from "@/components/small-forms";
import { getDb } from "@/db";
import { nameIn } from "@/i18n";
import { getT } from "@/i18n/server";
import { readInvite } from "@/server/mosques";
import { getUser } from "@/server/session";
export const metadata: Metadata = { robots: { index: false }, referrer: "no-referrer" };
export default async function Invite({ params }: PageProps<"/invite/[token]">) {
  const { token } = await params;
  const [{ t, lang }, invite, user] = await Promise.all([getT(), getDb().then((db) => readInvite(db, token)), getUser()]);
  if (!invite) return <Narrow title={t("invite.gone")} intro={t("invite.goneHelp")}><Link className="btn btn-main" href="/">{t("nav.find")}</Link></Narrow>;
  const name = invite.target ? [nameIn(lang, invite.target), invite.target.area].filter(Boolean).join(", ") : invite.newName!;
  return (
    <Narrow title={t("invite.title", { from: nameIn(lang, invite.from) })} intro={<>{t("invite.for", { name })} {t("invite.body")}</>}>
      {user ? <div className="card p-6"><AcceptInvite token={token} newName={invite.newName} /></div> : <><p className="mb-4 font-semibold">{t("invite.signIn")}</p><AuthForm next={`/invite/${token}`} startWith="register" /></>}
    </Narrow>
  );
}
