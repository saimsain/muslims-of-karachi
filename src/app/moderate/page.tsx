import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Act } from "@/components/act";
import { ChangeList, changeRows } from "@/components/change-list";
import { Narrow } from "@/components/narrow";
import { ResetMaker } from "@/components/reset-maker";
import { getDb } from "@/db";
import { changesSchema, type MosqueChanges, same, timesPatch } from "@/lib/mosque-fields";
import type { JamaatTimes } from "@/lib/times";
import { type Key, nameIn, translator, dictionaries } from "@/i18n";
import { AREAS, lastCheck } from "@/server/google-check";
import { EDITS_SHOWN, GOOGLE, moderationQueue, QUEUE_SHOWN, recentEdits, season, VERIFIED_SHOWN } from "@/server/mosques";
import { requireUser } from "@/server/session";

// Moderator pages are English only in V1.
const t = translator(dictionaries.en);
export const metadata: Metadata = { title: "Moderation", robots: { index: false } };
type M = { nameEn: string | null; nameUr: string | null; area: string | null; town: string | null; latitude: number; longitude: number; slug: string; status: string };
const title = (m: M) => [nameIn("en", m), m.nameEn && m.nameUr, m.area, m.town].filter(Boolean).join(", ");
const date = (d: Date | null) => d?.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Karachi" }) ?? "";
function Head({ m }: { m: M }) {
  return <p className="font-semibold">{m.status === "published" ? <Link className="link" href={`/m/${m.slug}`}>{title(m)}</Link> : title(m)} <a className="link text-sm font-normal" target="_blank" rel="noreferrer" href={`https://www.google.com/maps/search/?api=1&query=${m.latitude},${m.longitude}`}>Check on Google Maps</a></p>;
}
type P = { name: string; phone: string | null; email: string | null } | null;
const who = (p: P) => p && `${p.name} (${p.phone ?? p.email})`;
/** The fields a person can change, out of everything the history keeps. */
function edited(before: Record<string, unknown>, after: Record<string, unknown>) {
  const c = Object.fromEntries(Object.entries(after).filter(([k, v]) => k in changesSchema.shape && !same(before[k], v))) as MosqueChanges;
  return changeRows(t, before, "times" in c ? { ...c, times: timesPatch((before.times ?? {}) as JamaatTimes, (after.times ?? {}) as JamaatTimes) } : c);
}
function Section({ title, n, empty, children }: { title: string; n: number; empty: string; children: React.ReactNode }) {
  return <section className="mb-10"><h2 className="mb-3 text-xl">{title}{n > 0 && ` (${n})`}</h2>{n ? <ul className="space-y-3">{children}</ul> : <p className="text-soft">{empty}</p>}</section>;
}
const card = "card space-y-3 p-5", row = "flex flex-wrap gap-2";

export default async function Moderate({ searchParams }: PageProps<"/moderate">) {
  const user = await requireUser("/moderate");
  if (user.role !== "moderator") notFound();
  const db = await getDb();
  const { find, edits } = await searchParams, search = typeof find === "string" ? find.slice(0, 80) : "", by = typeof edits === "string" ? edits.slice(0, 80) : "";
  const [q, { ramadan, since }, google, recent] = await Promise.all([moderationQueue(db, user, search), season(db), lastCheck(db), recentEdits(db, user, by)]);
  return (
    <Narrow title="Moderation"><div lang="en" dir="ltr">
      <Section title="Claims" n={q.openClaims.length} empty="No claims waiting.">{q.openClaims.map(({ claim: c, mosque: m, person: p }) => (
        <li key={c.id} className={card}><Head m={m} />{m.status === "pending" && <p className="rounded-lg bg-ochre-pale p-2">New mosque. Approving also puts it on the map, so check the name and pin.</p>}
          <p>{p.name}, {c.position}. Call <a className="link" href={`tel:${c.contactPhone}`}>{c.contactPhone}</a>. Account: {p.phone ?? p.email}</p><p className="whitespace-pre-line text-soft" dir="auto">{c.evidence}</p>
          <div className={row}><Act kind="main" job={{ do: "claim", id: c.id, yes: true }} confirm={`Make ${p.name} the caretaker of ${nameIn("en", m)}?`}>Approve</Act><Act job={{ do: "claim", id: c.id, yes: false }}>Reject</Act></div></li>))}</Section>
      <p className="mb-6 text-soft">{google ? <>Google Maps last checked {date(google.at)}: {google.added} new, {google.moved} moved.{google.areas < AREAS && ` Only ${google.areas} of ${AREAS} parts of Karachi came through.`}</> : "The monthly Google Maps check has not run yet."}</p>
      {[q.newMosques, q.openSuggestions].some((l) => l.length === QUEUE_SHOWN) && <p className="mb-6 text-soft">Long lists show the first {QUEUE_SHOWN}. More appear as you work through them.</p>}
      <Section title="New mosques" n={q.newMosques.length} empty="No new mosques waiting.">{q.newMosques.map((m) => (
        <li key={m.id} className={card}><Head m={m} />{m.address && <p dir="auto">{m.address}</p>}{m.googleId && <p className="text-soft">Found on Google Maps by the monthly check. Look at the name and pin before adding it.</p>}{m.person && <p className="text-soft" dir="auto">Sent by {who(m.person)}</p>}{m.isVerified && <p className="text-soft">Came through an invite. Its caretaker is already set.</p>}
          <div className={row}><Act kind="main" job={{ do: "status", id: m.id, to: "published" }}>Put on the map</Act><Act job={{ do: "status", id: m.id, to: "hidden" }}>Reject</Act></div></li>))}</Section>
      <Section title="Corrections and reports" n={q.openSuggestions.length} empty="Nothing waiting.">{q.openSuggestions.map(({ suggestion: s, mosque: m, person: p, claimed }) => (
        <li key={s.id} className={card}><Head m={m} />{s.senderHash !== GOOGLE && <p className="text-soft" dir="auto">{p ? `Sent by ${who(p)}` : s.kind === "report" ? "Sent by a visitor. Reports need no account." : "Sent before corrections needed an account."}</p>}{claimed && !s.moderatorOnly && <p className="text-sm text-soft">The caretaker can also decide this one.</p>}
          {s.kind === "report" ? <p className="font-semibold text-brick">{t(`report.${s.reason}` as Key)}</p> : <ChangeList t={t} rows={changeRows(t, m, s.changes)} />}
          {s.note && <p className="text-soft" dir="auto">“{s.note}”</p>}
          <div className={row}>{s.kind === "report" ? <><Act job={{ do: "suggestion", id: s.id, yes: true }}>Mark as dealt with</Act>{m.status === "published" && <Act kind="danger" job={{ do: "status", id: m.id, to: "hidden" }} confirm="Take this mosque off the site?">Hide mosque</Act>}</> : <Act kind="main" job={{ do: "suggestion", id: s.id, yes: true }}>Apply</Act>}
            <Act job={{ do: "suggestion", id: s.id, yes: false }}>Dismiss</Act></div></li>))}</Section>
      <form id="edits" action="/moderate#edits" className="mb-3 flex gap-2"><label className="grow"><span className="mb-1 block font-semibold">Find who changed what</span><input name="edits" type="search" className="field" defaultValue={by} placeholder="Mosque, area, or the person's name, number or email" /></label><button className="btn btn-plain self-end">Search</button></form>
      <Section title="Recent edits" n={recent.length} empty={by ? "None match that search." : "Nothing has been changed yet."}>{recent.map((e) => (
        <li key={e.id} className={card}><Head m={e.mosque} /><p className="text-soft" dir="auto">{e.action === "submitted" ? "Added by" : e.action === "revoked" ? "Caretaker removed and page put back by" : "Changed by"} {who(e.author) ?? (e.action === "google pin" ? "the monthly Google Maps check" : "a visitor without an account")}, {date(e.at)}.{e.approver && ` Approved by ${e.approver.name}.`}</p>
          {e.action !== "submitted" && <ChangeList t={t} rows={edited(e.before, e.after)} heads={["Before", "After"]} />}</li>))}</Section>
      {recent.length === EDITS_SHOWN && <p className="-mt-7 mb-10 text-soft">Showing the newest {EDITS_SHOWN}. Search to reach the others.</p>}
      {q.review.length > 0 && <Section title="Vouched for by a mosque that was revoked" n={q.review.length} empty="">{q.review.map((m) => (
        <li key={m.id} className={card}><Head m={m} /><p className="text-soft">Still live, but it cannot send invites until you decide.</p><div className={row}><Act kind="main" job={{ do: "clearReview", id: m.id }}>It is genuine</Act><Act kind="danger" job={{ do: "revoke", id: m.id, restore: true }} confirm="Remove its caretaker and undo their changes?">Revoke</Act></div></li>))}</Section>}
      <form id="verified" action="/moderate#verified" className="mb-3 flex gap-2"><label className="grow"><span className="mb-1 block font-semibold">Find a verified mosque</span><input name="find" type="search" className="field" defaultValue={search} placeholder="Mosque, area, or its caretaker's name or number" /></label><button className="btn btn-plain self-end">Search</button></form>
      {q.verified.length === VERIFIED_SHOWN && <p className="mb-3 text-soft">Showing the newest {VERIFIED_SHOWN}. Search to reach the others.</p>}
      <Section title="Verified mosques" n={q.verified.length} empty={search ? "None match that search." : "None yet. They appear here once a claim is approved or an invite accepted."}>{q.verified.map((m) => (
        <li key={m.id} className={card}><Head m={m} /><p className="text-soft">{m.person?.name ?? "No caretaker"}{m.person && ` (${m.person.phone ?? m.person.email})`}. {m.via === "invite" ? `Invited by ${m.voucher?.isVerified ? [nameIn("en", m.voucher), m.voucher.area].filter(Boolean).join(", ") : "a mosque that is no longer verified"}` : "Claim approved"}, {date(m.at)}.</p>
          <div className={row}><Act kind="danger" job={{ do: "revoke", id: m.id, restore: true }} confirm="Remove the caretaker, sign them out, cancel their invites and put the listing back as it was before they took it on?">Revoke and undo their changes</Act><Act job={{ do: "revoke", id: m.id, restore: false }} confirm="Remove the caretaker but keep the details they entered?">Revoke, keep details</Act></div></li>))}</Section>
      {q.hidden.length > 0 && <Section title="Hidden" n={q.hidden.length} empty="">{q.hidden.map((m) => <li key={m.id} className={card}><Head m={m} /><div className={row}><Act job={{ do: "status", id: m.id, to: "published" }}>Put back on the map</Act></div></li>)}</Section>}
      <section className="card mb-6 space-y-3 p-5"><h2 className="text-xl">Ramadan notice</h2><p>{ramadan ? `On since ${date(since)}. Times set before then carry a warning. Turn it off on Eid.` : `${since ? `Off since ${date(since)}. Times set before then carry a warning.` : "Off."} Turn it on when the moon is sighted, and off on Eid: jamaat times change on both days.`}</p><Act job={{ do: "ramadan", on: !ramadan }}>{ramadan ? "Turn off" : "Turn on"}</Act></section>
      <section className="card space-y-3 p-5"><h2 className="text-xl">Password reset</h2><ResetMaker /></section>
    </div></Narrow>
  );
}
