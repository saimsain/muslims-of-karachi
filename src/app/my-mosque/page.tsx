import type { Metadata } from "next";
import Link from "next/link";
import { Act } from "@/components/act";
import { ChangeList, changeRows } from "@/components/change-list";
import { InviteMaker } from "@/components/invite-maker";
import { MosqueForm } from "@/components/mosque-form";
import { Narrow } from "@/components/narrow";
import { getDb } from "@/db";
import { type Key, nameIn } from "@/i18n";
import { getT } from "@/i18n/server";
import { toEditable } from "@/lib/editable";
import { caretakerSuggestions, listInvites, myClaims, myMosques } from "@/server/mosques";
import { placeText } from "@/lib/urdu-places";
import { requireUser } from "@/server/session";

export async function generateMetadata(): Promise<Metadata> { return { title: (await getT()).t("dash.title"), robots: { index: false } }; }
export default async function MyMosque() {
  const user = await requireUser("/my-mosque");
  const db = await getDb();
  const [{ t, lang }, mosques, claims] = await Promise.all([getT(), myMosques(db, user.id), myClaims(db, user.id)]);
  const now = new Date();
  const waiting = claims.filter((c) => c.status !== "approved");
  const parts = await Promise.all(mosques.filter((m) => m.status !== "hidden").map(async (m) => ({ m, suggestions: await caretakerSuggestions(db, m.id), invites: await listInvites(db, m.id) })));
  const date = (d: Date) => d.toLocaleDateString(lang === "ur" ? "ur-PK-u-nu-latn" : "en-GB", { day: "numeric", month: "long", timeZone: "Asia/Karachi" });
  return (
    <Narrow title={t("dash.title")}>
      {!parts.length && <div className="card p-6"><p className="text-lg font-semibold">{t("dash.none")}</p><p className="mt-1 text-soft">{t("dash.noneHelp")}</p><div className="mt-4 flex flex-wrap gap-2"><Link className="btn btn-main" href="/">{t("nav.find")}</Link><Link className="btn btn-plain" href="/add">{t("nav.add")}</Link></div></div>}
      {parts.map(({ m, suggestions, invites }) => (
        <div key={m.id} className="mb-14 space-y-8">
          <div><h2 className="text-2xl">{nameIn(lang, m)}</h2><p className="text-soft">{placeText(lang, m.area, m.town)}</p>
            {m.status === "pending" ? <p className="mt-2 rounded-lg bg-ochre-pale p-3">{t("dash.pending")}</p> : <p className="flex flex-wrap gap-x-4"><Link className="link" href={`/m/${m.slug}`}>{t("dash.view")}</Link><Link className="link" href={`/m/${m.slug}/poster`}>{t("poster.title")}</Link></p>}</div>
          {suggestions.length > 0 && <section><h3 className="mb-3 text-xl">{t("dash.suggestions")}</h3><ul className="space-y-4">{suggestions.map((s) => (
            <li key={s.id} className="card p-5"><ChangeList t={t} rows={changeRows(t, m, s.changes)} />{s.note && <p className="mt-3 text-soft" dir="auto">“{s.note}”</p>}
              <div className="mt-4 flex gap-2"><Act kind="main" job={{ do: "suggestion", id: s.id, yes: true }}>{t("dash.apply")}</Act><Act job={{ do: "suggestion", id: s.id, yes: false }}>{t("dash.dismiss")}</Act></div></li>))}</ul></section>}
          <section><h3 className="mb-3 text-xl">{t("dash.details")}</h3><MosqueForm key={m.id} mosqueId={m.id} initial={toEditable(m)} mode="edit" back={`/m/${m.slug}`} /></section>
          {m.isVerified && m.status === "published" && !m.needsReview && <section className="card p-5"><h3 className="text-xl">{t("dash.invites")}</h3><p className="mb-4 mt-1 text-soft">{t("dash.invitesHelp")}</p><InviteMaker mosqueId={m.id} slug={m.slug} />
            {invites.length > 0 && <ul className="mt-5 divide-y divide-line border-t border-line">{invites.map((i) => {
              const open = !i.usedAt && !i.revokedAt && i.expiresAt > now;
              return <li key={i.id} className="flex flex-wrap items-center justify-between gap-2 py-2"><span dir="auto">{i.newName ?? [nameIn(lang, i), i.area].filter(Boolean).join(", ")}</span><span className="flex items-center gap-3 text-sm text-soft">{open ? t("dash.inviteOpen", { date: date(i.expiresAt) }) : t(i.usedAt ? "dash.inviteUsed" : i.revokedAt ? "dash.inviteCancelled" : "dash.inviteExpired")}{open && <Act job={{ do: "cancelInvite", mosqueId: m.id, id: i.id }}>{t("dash.cancel")}</Act>}</span></li>;
            })}</ul>}</section>}
        </div>
      ))}
      {waiting.length > 0 && <section className="mt-8"><h2 className="text-xl">{t("dash.claims")}</h2><ul className="card mt-3 divide-y divide-line">{waiting.map((c) => <li key={c.id} className="flex justify-between gap-3 px-5 py-3"><span>{[nameIn(lang, c), c.area].filter(Boolean).join(", ")}</span><span className="text-soft">{t(`dash.status.${c.status}` as Key)}</span></li>)}</ul></section>}
    </Narrow>
  );
}
