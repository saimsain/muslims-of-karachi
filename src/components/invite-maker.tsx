"use client";
import { Check, Copy } from "lucide-react";
import { useRouter } from "next/navigation";
import { useDeferredValue, useMemo, useState, useTransition } from "react";
import type { Key } from "@/i18n";
import { useLang } from "@/i18n/client";
import { haystack, type Listing, matcher } from "@/lib/listing";
import { placeText } from "@/lib/urdu-places";
import { waLink } from "@/lib/site";
import { createInvite } from "@/server/actions";
import { attempt } from "./attempt";
import { Field, Problem } from "./form-bits";
import { useMosques } from "./use-mosques";

export function InviteMaker({ mosqueId, slug }: { mosqueId: string; slug: string }) {
  const { t, lang } = useLang();
  const router = useRouter();
  const { all, failed, retry } = useMosques();
  const [q, setQ] = useState("");
  const [err, setErr] = useState<Key | null>(null);
  const [made, setMade] = useState<{ url: string; name: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const [busy, start] = useTransition();
  const nameOf = (l: Listing) => (lang === "ur" ? l.ur ?? l.en : l.en ?? l.ur) ?? "";
  const typed = q.trim();
  const query = useDeferredValue(typed);
  const hay = useMemo(() => (all ?? []).filter((l) => l.slug !== slug).map((l) => ({ l, text: haystack(l) })), [all, slug]);
  const hits = useMemo(() => {
    const hit = matcher(query);
    return query.length < 2 ? [] : hay.filter((x) => hit(x.text)).slice(0, 8).map((x) => x.l);
  }, [hay, query]);
  const make = (target: { slug: string } | { newName: string }, name: string) => { setErr(null); start(async () => {
    const r = await attempt(() => createInvite(mosqueId, target));
    if (!r.ok) return setErr(r.err);
    setMade({ url: `${location.origin}/invite/${r.data}`, name }); setQ(""); setCopied(false); router.refresh();
  }); };
  const option = "flex min-h-11 w-full flex-wrap items-baseline gap-x-2 px-4 py-2 text-start hover:bg-glaze disabled:opacity-60";
  if (made) return (
    <div role="status" className="rounded-[10px] bg-turquoise-pale p-4">
      <p>{t("dash.inviteReady", { name: made.name })}</p>
      <input readOnly aria-label={t("dash.copy")} dir="ltr" className="field mt-3" value={made.url} onFocus={(e) => e.target.select()} />
      <div className="mt-3 flex flex-wrap gap-2">
        <a className="btn btn-main" target="_blank" rel="noreferrer" href={waLink(t("dash.inviteText", made))}>{t("dash.whatsapp")}</a>
        <button type="button" className="btn btn-plain" onClick={() => void navigator.clipboard.writeText(made.url).then(() => setCopied(true))}>{copied ? <Check aria-hidden className="size-4" /> : <Copy aria-hidden className="size-4" />}{t(copied ? "dash.copied" : "dash.copy")}</button>
        <button type="button" className="btn btn-plain" onClick={() => setMade(null)}>{t("dash.invites")}</button>
      </div>
    </div>
  );
  return (
    <div className="space-y-3">
      <Field label={t("dash.inviteWhich")}>{(a) => <input {...a} className="field" type="search" dir="auto" maxLength={100} placeholder={t("dash.inviteSearch")} value={q} onChange={(e) => setQ(e.target.value)} />}</Field>
      {typed.length >= 2 && !all && (failed
        ? <p role="alert">{t("home.loadError")} <button type="button" className="link" onClick={retry}>{t("home.retry")}</button></p>
        : <p role="status" className="text-soft">{t("home.loading")}</p>)}
      {all && typed.length >= 2 && (hits.length > 0 || typed.length >= 3) && <ul className="card divide-y divide-line overflow-hidden">
        {hits.map((l) => <li key={l.slug}><button type="button" disabled={busy || l.verified} className={option} onClick={() => make({ slug: l.slug }, nameOf(l))}><b className="font-semibold" dir="auto">{nameOf(l)}</b><span className="text-sm text-soft">{placeText(lang, l.area, l.town)}{l.verified && ` · ${t("dash.inviteTaken")}`}</span></button></li>)}
        {typed.length >= 3 && <li><button type="button" disabled={busy} className={`${option} text-cobalt`} onClick={() => { if (window.confirm(t("dash.inviteNewSure", { name: typed }))) make({ newName: typed }, typed); }}>{t("dash.inviteNew", { name: typed })}</button></li>}
      </ul>}
      <Problem err={err} />
    </div>
  );
}
