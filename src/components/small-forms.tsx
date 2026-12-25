"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import type { Key } from "@/i18n";
import { useLang } from "@/i18n/client";
import { distanceText } from "@/i18n/format";
import { metresBetween, type Point } from "@/lib/listing";
import { MAIL, WHATSAPP, waLink } from "@/lib/site";
import { acceptInvite, claimMosque, register, reportMosque, requestReset, resetPassword, type Result, signIn, submitMosque } from "@/server/actions";
import { attempt } from "./attempt";
import { Arrived, Field, Problem, Submit, Trap } from "./form-bits";
import { PinPicker } from "./pin-picker";
import { useMosques } from "./use-mosques";

function useSend<T>(work: () => Promise<Result<T>>, after: (data: T) => void) {
  const [err, setErr] = useState<Key | null>(null);
  const [busy, start] = useTransition();
  return { err, busy, setErr, send: (e: React.FormEvent) => { e.preventDefault(); setErr(null); start(async () => { const r = await attempt(work); if (r.ok) after(r.data); else setErr(r.err); }); } };
}
const Done = ({ text, back, backText }: { text: string; back: string; backText: string }) => <Arrived className="card p-6"><p className="text-lg font-semibold">{text}</p><Link className="btn btn-main mt-4" href={back}>{backText}</Link></Arrived>;

export function AuthForm({ next, startWith = "signIn" }: { next: string; startWith?: "signIn" | "register" }) {
  const { t } = useLang();
  const router = useRouter();
  const [mode, setMode] = useState(startWith);
  const [f, setF] = useState({ name: "", contact: "", password: "" });
  const { err, busy, send, setErr } = useSend(() => (mode === "signIn" ? signIn(f.contact, f.password) : register(f.name, f.contact, f.password)), () => { router.replace(next); router.refresh(); });
  const isNew = mode === "register";
  // Inside a claim or an invite the page already has its own title.
  const Heading = startWith === "register" ? "h2" : "h1";
  return (
    <form onSubmit={send} className="card space-y-5 p-6">
      <Heading className="text-2xl">{t(isNew ? "auth.register" : "auth.signIn")}</Heading>
      {isNew && <Field label={t("form.yourName")}>{(a) => <input {...a} className="field" dir="auto" autoComplete="name" required value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />}</Field>}
      <Field label={t("form.contact")} help={isNew && MAIL ? t("auth.emailBest") : undefined}>{(a) => <input {...a} className="field" dir="ltr" autoComplete="username" required value={f.contact} onChange={(e) => setF({ ...f, contact: e.target.value })} />}</Field>
      <Field label={t("form.password")} help={isNew ? t("form.passwordHelp") : undefined}>{(a) => <input {...a} type="password" className="field" dir="ltr" autoComplete={isNew ? "new-password" : "current-password"} required value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} />}</Field>
      <Problem err={err} />
      <Submit busy={busy}>{t(isNew ? "auth.register" : "auth.signIn")}</Submit>
      <div className="space-y-1 border-t border-line pt-4 text-sm">
        <button type="button" className="link min-h-11 text-base" onClick={() => { setMode(isNew ? "signIn" : "register"); setErr(null); }}>{t(isNew ? "auth.toSignIn" : "auth.toRegister")}</button>
        <p className="text-soft">{isNew ? t("auth.why") : <Link className="link inline-flex min-h-11 items-center text-base" href="/forgot">{t("auth.forgot")}</Link>}</p>
      </div>
    </form>
  );
}
export function ForgotForm() {
  const { t } = useLang();
  const [contact, setContact] = useState("");
  const [via, setVia] = useState<"email" | "whatsapp" | null>(null);
  const { err, busy, send } = useSend(() => requestReset(contact), setVia);
  // Kept in its own direction, or Urdu text around it would swap the parts of a number.
  const typed = `\u2066${contact.trim()}\u2069`;
  const ask = WHATSAPP && <a className={via === "whatsapp" ? "btn btn-main" : "link"} target="_blank" rel="noreferrer" href={waLink(t("auth.askResetText", { contact: typed }), WHATSAPP)}>{t("auth.askReset")}</a>;
  if (via) return (
    <Arrived className="card space-y-4 p-6"><h1 className="text-2xl">{t(via === "email" ? "auth.sentTitle" : "auth.forgotTitle")}</h1>
      <p dir="auto">{t(via === "email" ? "auth.sent" : !WHATSAPP ? "auth.byNobody" : contact.includes("@") ? "auth.byWhatsappEmail" : "auth.byWhatsapp", { contact: typed })}</p>{ask}
      <button type="button" className="link block min-h-11" onClick={() => setVia(null)}>{t("auth.tryOther")}</button></Arrived>
  );
  return (
    <form onSubmit={send} className="card space-y-5 p-6"><h1 className="text-2xl">{t("auth.forgotTitle")}</h1><p>{t("auth.forgotIntro")}</p>
      <Field label={t("form.contact")}>{(a) => <input {...a} className="field" dir="ltr" autoComplete="username" required value={contact} onChange={(e) => setContact(e.target.value)} />}</Field>
      <Problem err={err} />{err === "err.mail" && ask && <p>{ask}</p>}<Submit busy={busy}>{t("auth.forgotSend")}</Submit>
      <p><Link className="link inline-flex min-h-11 items-center" href="/sign-in">{t("auth.backToSignIn")}</Link></p>
    </form>
  );
}
export function ResetForm({ token }: { token: string }) {
  const { t } = useLang();
  const router = useRouter();
  const [password, setPassword] = useState("");
  const { err, busy, send } = useSend(() => resetPassword(token, password), () => { router.replace("/my-mosque"); router.refresh(); });
  return (
    <form onSubmit={send} className="card space-y-5 p-6"><h1 className="text-2xl">{t("auth.resetTitle")}</h1>
      <Field label={t("form.password")} help={t("form.passwordHelp")}>{(a) => <input {...a} type="password" className="field" dir="ltr" autoComplete="new-password" required value={password} onChange={(e) => setPassword(e.target.value)} />}</Field>
      <Problem err={err} /><Submit busy={busy}>{t("auth.resetSend")}</Submit>
    </form>
  );
}

const noClaim = { position: "", contactPhone: "", evidence: "" };
function ClaimFields({ value, onChange }: { value: typeof noClaim; onChange: (v: typeof noClaim) => void }) {
  const { t } = useLang();
  return (
    <>
      <Field label={t("claim.position")} help={t("claim.positionHelp")}>{(a) => <input {...a} className="field" dir="auto" maxLength={80} required value={value.position} onChange={(e) => onChange({ ...value, position: e.target.value })} />}</Field>
      <Field label={t("claim.phone")} help={t("claim.phoneHelp")}>{(a) => <input {...a} type="tel" dir="ltr" className="field" autoComplete="tel" required value={value.contactPhone} onChange={(e) => onChange({ ...value, contactPhone: e.target.value })} />}</Field>
      <Field label={t("claim.evidence")} help={t("claim.evidenceHelp")}>{(a) => <textarea {...a} className="field min-h-24" dir="auto" maxLength={1000} required value={value.evidence} onChange={(e) => onChange({ ...value, evidence: e.target.value })} />}</Field>
    </>
  );
}
export function ClaimForm({ mosqueId }: { mosqueId: string }) {
  const { t } = useLang();
  const [f, setF] = useState(noClaim);
  const [done, setDone] = useState(false);
  const { err, busy, send } = useSend(() => claimMosque(mosqueId, f), () => setDone(true));
  if (done) return <Done text={t("claim.done")} back="/my-mosque" backText={t("nav.account")} />;
  return <form onSubmit={send} className="card space-y-5 p-6"><ClaimFields value={f} onChange={setF} /><Problem err={err} /><Submit busy={busy}>{t("claim.send")}</Submit></form>;
}

const REASONS = ["closed", "wrongPlace", "duplicate", "notMosque", "other"] as const;
export function ReportForm({ mosqueId, back }: { mosqueId: string; back: string }) {
  const { t } = useLang();
  const [reason, setReason] = useState("");
  const [note, setNote] = useState("");
  const [trap, setTrap] = useState("");
  const [done, setDone] = useState(false);
  const { err, busy, send } = useSend(() => reportMosque(mosqueId, reason, note, trap), () => setDone(true));
  if (done) return <Done text={t("report.done")} back={back} backText={t("suggest.back")} />;
  return (
    <form onSubmit={send} className="card relative space-y-5 p-6">
      <fieldset className="space-y-1"><legend className="sr-only">{t("report.title")}</legend>
        {REASONS.map((r) => <label key={r} className="flex min-h-11 cursor-pointer items-center gap-3"><input type="radio" name="reason" required className="size-5 accent-cobalt" checked={reason === r} onChange={() => setReason(r)} />{t(`report.${r}`)}</label>)}
      </fieldset>
      <Field label={t("report.note")}>{(a) => <textarea {...a} className="field min-h-24" dir="auto" maxLength={500} required={reason === "other"} value={note} onChange={(e) => setNote(e.target.value)} />}</Field>
      <Trap value={trap} onChange={setTrap} /><Problem err={err} /><Submit busy={busy}>{t("report.send")}</Submit>
    </form>
  );
}

type Identity = { nameEn: string; nameUr: string; address: string; pin: Point | null };
function IdentityFields({ value, onChange }: { value: Identity; onChange: (v: Identity) => void }) {
  const { t, lang } = useLang();
  const { all, failed, retry } = useMosques();
  const near = value.pin && all ? all.map((l) => ({ l, d: metresBetween(value.pin!, l) })).filter((x) => x.d < 120).sort((a, b) => a.d - b.d).slice(0, 4) : [];
  return (
    <>
      <Field label={t("form.nameEn")}>{(a) => <input {...a} className="field" dir="ltr" maxLength={100} value={value.nameEn} onChange={(e) => onChange({ ...value, nameEn: e.target.value })} />}</Field>
      <Field label={t("form.nameUr")}>{(a) => <input {...a} className="field" dir="rtl" lang="ur" maxLength={100} value={value.nameUr} onChange={(e) => onChange({ ...value, nameUr: e.target.value })} />}</Field>
      <div><p className="mb-1 font-semibold">{t("form.pin")}</p><PinPicker value={value.pin} onChange={(pin) => onChange({ ...value, pin })} />
        {value.pin && !all && failed && <p role="alert" className="mt-3">{t("home.loadError")} <button type="button" className="link" onClick={retry}>{t("home.retry")}</button></p>}
        {near.length > 0 && <div role="status" className="mt-3 rounded-lg bg-ochre-pale p-3"><p className="font-semibold">{t("add.nearbyWarn")}</p><ul>{near.map(({ l, d }) => <li key={l.slug}><Link className="link" target="_blank" href={`/m/${l.slug}`}>{lang === "ur" ? l.ur ?? l.en : l.en ?? l.ur}</Link> · {distanceText(t, d)}</li>)}</ul></div>}</div>
      <Field label={t("form.address")}>{(a) => <input {...a} className="field" dir="auto" maxLength={200} value={value.address} onChange={(e) => onChange({ ...value, address: e.target.value })} />}</Field>
    </>
  );
}
const toFields = (v: Identity) => ({ nameEn: v.nameEn, nameUr: v.nameUr, address: v.address, ...(v.pin ? { latitude: v.pin.lat, longitude: v.pin.lng } : {}) });

const noIdentity: Identity = { nameEn: "", nameUr: "", address: "", pin: null };
type Draft = { v: Identity; mine: boolean; claim: typeof noClaim };
const DRAFT = "add-mosque";
// Storage can be switched off in the browser; the form then works without a draft.
const readDraft = (): Draft | null => { try { return JSON.parse(sessionStorage.getItem(DRAFT) ?? "null") as Draft | null; } catch { return null; } };
const saveDraft = (d: Draft) => { try { sessionStorage.setItem(DRAFT, JSON.stringify(d)); } catch { /* see above */ } };
const forgetDraft = () => { try { sessionStorage.removeItem(DRAFT); } catch { /* see above */ } };
export function AddForm() {
  const { t } = useLang();
  const [v, setV] = useState<Identity>(noIdentity);
  const [mine, setMine] = useState(false);
  const [claim, setClaim] = useState(noClaim);
  const [trap, setTrap] = useState("");
  const [done, setDone] = useState(false);
  const [restored, setRestored] = useState(false);
  const { err, busy, send } = useSend(() => submitMosque(toFields(v), mine ? claim : null, trap), () => { forgetDraft(); setDone(true); });
  // A phone may drop this page while its owner looks something up, so what was typed is kept in this tab until it is sent.
  /* eslint-disable react-hooks/set-state-in-effect -- only the browser has the draft */
  useEffect(() => {
    const d = readDraft();
    if (d) { setV({ ...noIdentity, ...d.v }); setMine(!!d.mine); setClaim({ ...noClaim, ...d.claim }); }
    setRestored(true);
  }, []);
  /* eslint-enable react-hooks/set-state-in-effect */
  useEffect(() => { if (restored && !done) saveDraft({ v, mine, claim }); }, [restored, done, v, mine, claim]);
  if (done) return <Done text={t(mine ? "claim.done" : "add.done")} back="/" backText={t("nav.find")} />;
  return (
    <form onSubmit={send} className="card relative space-y-5 p-6">
      <p className="text-soft">{t("add.need")}</p>
      <IdentityFields key={restored ? "ready" : "start"} value={v} onChange={setV} />
      <label className="flex min-h-11 cursor-pointer items-center gap-3 font-semibold"><input type="checkbox" className="size-5 accent-cobalt" checked={mine} onChange={(e) => setMine(e.target.checked)} />{t("add.mine")}</label>
      {mine && <ClaimFields value={claim} onChange={setClaim} />}
      <Trap value={trap} onChange={setTrap} /><Problem err={err} /><Submit busy={busy}>{t("add.send")}</Submit>
    </form>
  );
}
export function AcceptInvite({ token, newName }: { token: string; newName: string | null }) {
  const { t } = useLang();
  const router = useRouter();
  const urdu = !!newName && /[\u0600-\u06ff]/.test(newName);
  const [v, setV] = useState<Identity>({ nameEn: urdu ? "" : newName ?? "", nameUr: urdu ? newName! : "", address: "", pin: null });
  const { err, busy, send } = useSend(() => acceptInvite(token, newName ? toFields(v) : {}), () => { router.replace("/my-mosque"); router.refresh(); });
  return <form onSubmit={send} className="space-y-5">{newName && <><p>{t("invite.newBody")}</p><IdentityFields value={v} onChange={setV} /></>}<Problem err={err} /><Submit busy={busy}>{t("invite.accept")}</Submit></form>;
}
