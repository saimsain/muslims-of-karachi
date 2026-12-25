"use client";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import type { Key } from "@/i18n";
import { useLang } from "@/i18n/client";
import type { Editable } from "@/lib/editable";
import { type MosqueChanges, onlyChanged, same, timesPatch } from "@/lib/mosque-fields";
import { mergeBoard } from "@/lib/board";
import { type JamaatTimes, mergeTimes, timeProblems } from "@/lib/times";
import { prayerName } from "@/i18n/format";
import { editMosque, suggestEdit } from "@/server/actions";
import { PHOTO } from "@/lib/site";
import { attempt } from "./attempt";
import { Arrived, Field, Problem, Submit, Trap, YesNo } from "./form-bits";
import { PhotoReader } from "./photo-reader";
import { PinPicker } from "./pin-picker";
import { TimesEditor } from "./times-editor";

/** Brings in newer saved values while keeping whatever this person has changed but not sent. */
const rebase = (typed: Editable, base: Editable, fresh: Editable): Editable => ({
  ...Object.fromEntries((Object.keys(fresh) as (keyof Editable)[]).map((k) => [k, same(typed[k], base[k]) ? fresh[k] : typed[k]])) as Editable,
  times: mergeTimes(fresh.times, timesPatch(base.times, typed.times)),
});
/** Used by visitors sending a correction and by caretakers editing their own page. */
export function MosqueForm({ mosqueId, initial, mode, back }: { mosqueId: string; initial: Editable; mode: "suggest" | "edit"; back: string }) {
  const { t } = useLang();
  const router = useRouter();
  const [base, setBase] = useState(initial);
  const [v, setV] = useState(initial);
  const [from, setFrom] = useState(initial);
  if (!same(from, initial)) { setFrom(initial); setBase(initial); setV(rebase(v, base, initial)); }
  const [note, setNote] = useState("");
  const [trap, setTrap] = useState("");
  const [showPin, setShowPin] = useState(false);
  const [err, setErr] = useState<Key | null>(null);
  const [done, setDone] = useState<Key | null>(null);
  const [busy, start] = useTransition();
  const set = <K extends keyof Editable>(k: K, x: Editable[K]) => { setV((o) => ({ ...o, [k]: x })); setDone(null); };
  const text = (k: "nameEn" | "nameUr" | "address" | "phone" | "website" | "womensNote" | "jumuahLanguage", label: Key, help?: Key, extra: React.ComponentProps<"input"> = {}) => (
    <Field label={t(label)} help={help && t(help)}>{(a) => <input {...a} className="field" dir="auto" value={v[k] ?? ""} onChange={(e) => set(k, e.target.value)} {...extra} />}</Field>
  );
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    // An emptied box and a never-filled one are the same thing.
    const tidy = Object.fromEntries(Object.entries(v).map(([k, x]) => [k, typeof x === "string" && !x.trim() ? null : x]));
    const changes = onlyChanged(base, { ...tidy, times: timesPatch(base.times, v.times) } as MosqueChanges);
    if (!Object.keys(changes).length) return setErr("err.noChange");
    setErr(null);
    start(async () => {
      if (mode === "suggest") {
        const r = await attempt(() => suggestEdit(mosqueId, changes, note, trap));
        if (r.ok) setDone("suggest.done"); else setErr(r.err);
      } else {
        const r = await attempt(() => editMosque(mosqueId, changes));
        if (r.ok) { setBase({ ...v }); setDone(r.data.held ? "dash.held" : "dash.saved"); router.refresh(); } else setErr(r.err);
      }
    });
  };
  if (mode === "suggest" && done) return <Arrived className="card p-6"><p className="text-lg font-semibold">{t(done)}</p><a className="btn btn-main mt-4" href={back}>{t("suggest.back")}</a></Arrived>;
  // Only the times this person changed, as the server judges only those.
  const wrong = err === "err.timeRange" ? timeProblems(Object.fromEntries(Object.entries(timesPatch(base.times, v.times) ?? {}).filter(([, x]) => x !== null)) as JamaatTimes, new Date()).map((s) => prayerName(t, s)) : [];
  const group = "card space-y-5 p-5";
  return (
    <form onSubmit={submit} className="relative space-y-6">
      <section className={group}><h2 className="text-xl">{t("form.times")}</h2>
        {PHOTO && <PhotoReader jumuahs={v.times.jumuah?.length ?? 0} onRead={(x) => { setDone(null); setV((o) => ({ ...o, times: mergeBoard(o.times, x), holdsJumuah: x.jumuah ? true : o.holdsJumuah })); }} />}
        <TimesEditor value={v.times} onChange={(x) => set("times", x)} holdsJumuah={v.holdsJumuah} onJumuah={(x) => set("holdsJumuah", x)} />
      </section>
      <section className={group}><h2 className="text-xl">{t("m.about")}</h2>
        <YesNo label={t("m.women")} value={v.womensSpace} onChange={(x) => set("womensSpace", x)} />
        {v.womensSpace && text("womensNote", "form.womensNote", "form.womensNoteHelp", { maxLength: 160 })}
        <YesNo label={t("m.parking")} value={v.parking} onChange={(x) => set("parking", x)} />
        <YesNo label={t("m.wheelchair")} value={v.wheelchair} onChange={(x) => set("wheelchair", x)} />
        {text("address", "form.address", undefined, { maxLength: 200 })}
        {text("phone", "form.phone", "form.phoneHelp", { type: "tel", inputMode: "tel", dir: "ltr" })}
        {text("website", "form.website", undefined, { inputMode: "url", dir: "ltr", maxLength: 300 })}
        {text("jumuahLanguage", "form.language", undefined, { maxLength: 60 })}
        {mode === "edit" && <Field label={t("form.notes")}>{(a) => <textarea {...a} className="field min-h-28" dir="auto" maxLength={600} value={v.notes ?? ""} onChange={(e) => set("notes", e.target.value)} />}</Field>}
      </section>
      <details className="card p-5" onToggle={(e) => setShowPin(e.currentTarget.open)}>
        <summary className="text-xl font-semibold">{t("suggest.identity")}</summary>
        <div className="mt-5 space-y-5">{text("nameEn", "form.nameEn", undefined, { maxLength: 100, dir: "ltr" })}{text("nameUr", "form.nameUr", undefined, { maxLength: 100, dir: "rtl", lang: "ur" })}
          {showPin && <PinPicker value={{ lat: v.latitude, lng: v.longitude }} onChange={(p) => { set("latitude", p.lat); set("longitude", p.lng); }} />}</div>
      </details>
      {mode === "suggest" && <Field label={t("suggest.note")}>{(a) => <textarea {...a} className="field min-h-20" dir="auto" maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />}</Field>}
      <Trap value={trap} onChange={setTrap} />
      <Problem err={err} more={wrong.length ? t("err.timeWhich", { prayers: wrong.join(t("photo.comma")) }) : undefined} />
      {done && <p role="status" className="rounded-lg bg-turquoise-pale p-3 font-semibold text-turquoise-deep">{t(done)}</p>}
      <Submit busy={busy}>{t(mode === "suggest" ? "suggest.send" : "dash.save")}</Submit>
    </form>
  );
}
