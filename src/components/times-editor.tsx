"use client";
import { Plus, X } from "lucide-react";
import { useState } from "react";
import { useLang } from "@/i18n/client";
import { prayerName } from "@/i18n/format";
import { same } from "@/lib/mosque-fields";
import type { JamaatTimes, JumuahSession } from "@/lib/times";
import { Field, YesNo } from "./form-bits";

type Props = { value: JamaatTimes; onChange: (t: JamaatTimes) => void; holdsJumuah: boolean | null; onJumuah: (v: boolean | null) => void };
/** A Jumuah as it is being typed. It counts only once it has a jamaat time. */
type Row = { key: number; talk: string; jamaat: string };
let nextKey = 0;
const row = (s?: JumuahSession): Row => ({ key: nextKey++, talk: s?.talk ?? "", jamaat: s?.jamaat ?? "" });
const toRows = (s?: JumuahSession[]) => (s?.length ? s.map(row) : [row()]);
const complete = (rows: Row[]): JumuahSession[] | undefined => {
  const done = rows.filter((r) => r.jamaat).map((r) => ({ jamaat: r.jamaat, ...(r.talk ? { talk: r.talk } : {}) }));
  return done.length ? done : undefined;
};
const box = "field num !w-auto min-w-36";

export function TimesEditor({ value, onChange, holdsJumuah, onJumuah }: Props) {
  const { t } = useLang();
  const [rows, setRows] = useState(() => toRows(value.jumuah));
  /** The minutes exactly as typed, so "1" on the way to "10" is not rewritten. */
  const [minutes, setMinutes] = useState<string | null>(null);
  // The times were replaced from outside, for example by applying a visitor's correction.
  if (!same(complete(rows), value.jumuah?.length ? value.jumuah : undefined)) setRows(toRows(value.jumuah));

  const set = (k: keyof JamaatTimes, v: JamaatTimes[keyof JamaatTimes] | undefined) => {
    const next = { ...value, [k]: v };
    if (!v || !v.length) delete next[k];
    onChange(next);
  };
  const mode = value.maghrib === undefined ? "blank" : value.maghrib.startsWith("+") ? "offset" : "fixed";
  const change = (next: Row[]) => {
    const list = next.length ? next : [row()];
    setRows(list);
    set("jumuah", complete(list));
  };
  const edit = (key: number, part: Partial<Row>) => {
    change(rows.map((r) => (r.key === key ? { ...r, ...part } : r)));
    if (part.jamaat) onJumuah(true);
  };
  return (
    <div className="space-y-5">
      <p className="text-soft">{t("form.timesHelp")}</p>
      <div className="grid gap-4 sm:grid-cols-2">
        {(["fajr", "dhuhr", "asr", "isha"] as const).map((p) => (
          <Field key={p} label={prayerName(t, p)}>{(a) => <input {...a} type="time" className={box} value={value[p] ?? ""} onChange={(e) => set(p, e.target.value)} />}</Field>
        ))}
      </div>
      <div className="flex flex-wrap items-end gap-3">
        <Field label={t("form.maghribMode")}>{(a) => (
          <select {...a} className="field !w-auto" value={mode} onChange={(e) => { setMinutes(null); set("maghrib", { blank: undefined, offset: "+3", fixed: "18:00" }[e.target.value]); }}>
            <option value="blank">{t("form.maghribBlank")}</option><option value="offset">{t("form.maghribOffset")}</option><option value="fixed">{t("form.maghribFixed")}</option>
          </select>)}</Field>
        {mode === "offset" && <input aria-label={t("form.maghribOffset")} type="text" inputMode="numeric" pattern="[0-9]{1,2}" required className="field num !w-24" value={minutes ?? value.maghrib!.slice(1)} onBlur={() => setMinutes(null)}
          onChange={(e) => { const digits = e.target.value.replace(/\D/g, "").replace(/^0+(?=\d)/, "").slice(0, 2); setMinutes(digits); if (digits) set("maghrib", `+${digits}`); }} />}
        {mode === "fixed" && <input aria-label={t("form.maghribFixed")} type="time" className={box} value={value.maghrib} onChange={(e) => { if (e.target.value) set("maghrib", e.target.value); }} />}
      </div>
      <YesNo label={t("form.jumuahHeld")} value={holdsJumuah} onChange={(v) => { onJumuah(v); if (v === false) set("jumuah", undefined); }} />
      {holdsJumuah !== false && (
        <div className="space-y-3">
          {rows.map((r) => (
            <div key={r.key} className="flex flex-wrap items-end gap-3">
              <Field label={t("form.jumuahTalk")}>{(a) => <input {...a} type="time" className={box} value={r.talk} onChange={(e) => edit(r.key, { talk: e.target.value })} />}</Field>
              <Field label={t("form.jumuahJamaat")}>{(a) => <input {...a} type="time" className={box} required={!!r.talk} value={r.jamaat} onChange={(e) => edit(r.key, { jamaat: e.target.value })} />}</Field>
              {(rows.length > 1 || r.talk || r.jamaat) && <button type="button" className="btn btn-plain" aria-label={t("form.remove")} onClick={() => change(rows.filter((x) => x.key !== r.key))}><X aria-hidden className="size-4" /></button>}
            </div>
          ))}
          {rows.length < 4 && rows.every((r) => r.jamaat) && <button type="button" className="link inline-flex min-h-11 items-center gap-1" onClick={() => change([...rows, row()])}><Plus aria-hidden className="size-4" />{t("form.jumuahAdd")}</button>}
        </div>
      )}
    </div>
  );
}
