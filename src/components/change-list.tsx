import type { Key, T } from "@/i18n";
import { prayerName, timeText } from "@/i18n/format";
import type { MosqueChanges } from "@/lib/mosque-fields";
import { type JamaatTimes, mergeTimes, parseClock, PRAYERS, type TimesPatch } from "@/lib/times";

const LABELS: Record<keyof MosqueChanges, Key> = {
  nameEn: "form.nameEn", nameUr: "form.nameUr", latitude: "form.pin", longitude: "form.pin", address: "form.address", phone: "form.phone", website: "form.website",
  holdsJumuah: "m.jumuah", womensSpace: "m.women", womensNote: "form.womensNote", parking: "m.parking", wheelchair: "m.wheelchair", jumuahLanguage: "form.language", notes: "form.notes", times: "form.times",
};
type Row = { label: string; from: string; to: string };
/** Turns a set of changes into plain "was / would be" rows that can be read at a glance. */
export function changeRows(t: T, current: Partial<Record<keyof MosqueChanges, unknown>>, changes: MosqueChanges): Row[] {
  const say = (v: unknown) => (v === null || v === undefined || v === "" ? t("m.unknown") : v === true ? t("m.yes") : v === false ? t("m.no") : String(v));
  const one = (v?: string) => (!v ? t("m.unknown") : v.startsWith("+") ? t("m.afterSunset", { n: v.slice(1) }) : timeText(t, parseClock(v) ?? 0));
  const rows: Row[] = [];
  for (const [k, v] of Object.entries(changes) as [keyof MosqueChanges, unknown][]) {
    if (k === "longitude" && "latitude" in changes) continue;
    if (k === "times") {
      const a = (current.times ?? {}) as JamaatTimes, b = mergeTimes(a, v as TimesPatch);
      for (const p of PRAYERS) if (a[p] !== b[p]) rows.push({ label: prayerName(t, p), from: one(a[p]), to: one(b[p]) });
      const j = (x: JamaatTimes) => (x.jumuah ?? []).map((s) => [s.talk && t("m.talk", { time: one(s.talk) }), one(s.jamaat)].filter(Boolean).join(", ")).join(" · ") || t("m.unknown");
      if (j(a) !== j(b)) rows.push({ label: t("prayer.jumuah"), from: j(a), to: j(b) });
    } else if (k === "latitude" || k === "longitude") {
      const c = current as { latitude: number; longitude: number };
      rows.push({ label: t("form.pin"), from: `${c.latitude}, ${c.longitude}`, to: `${changes.latitude ?? c.latitude}, ${changes.longitude ?? c.longitude}` });
    } else rows.push({ label: t(LABELS[k]), from: say(current[k]), to: say(v) });
  }
  return rows;
}
export function ChangeList({ t, rows, heads = [t("dash.now"), t("dash.suggested")] }: { t: T; rows: Row[]; heads?: [string, string] }) {
  return (
    <table className="w-full text-start"><thead className="text-sm text-soft"><tr><th /><th className="pe-3 text-start font-normal">{heads[0]}</th><th className="text-start font-normal">{heads[1]}</th></tr></thead>
      <tbody>{rows.map((r) => <tr key={r.label} className="border-t border-line align-top"><th scope="row" className="py-1.5 pe-3 text-start font-normal text-soft">{r.label}</th><td className="py-1.5 pe-3 [overflow-wrap:anywhere]" dir="auto">{r.from}</td><td className="py-1.5 font-semibold [overflow-wrap:anywhere]" dir="auto">{r.to}</td></tr>)}</tbody></table>
  );
}
