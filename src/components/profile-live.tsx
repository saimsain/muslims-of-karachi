"use client";
import { Check, Share2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import type { Key } from "@/i18n";
import { useLang } from "@/i18n/client";
import { prayerName, timeText } from "@/i18n/format";
import { dayStarts, type JamaatTimes, nextJamaat, parseClock, PRAYERS, resolveTime, type Slot } from "@/lib/times";
import { waLink } from "@/lib/site";
import { confirmTimes } from "@/server/actions";
import { ClockFace } from "./clock-face";
import { attempt } from "./attempt";
import { useStarted } from "./early";
import { Arrived } from "./form-bits";
import { NextLine } from "./next-line";
import { useNow } from "./use-now";

type P = { times: JamaatTimes; holdsJumuah: boolean | null; initialNow: string };
export function NextJamaat({ times, holdsJumuah, initialNow }: P) {
  return <NextLine times={times} jumuah={holdsJumuah} now={useNow(initialNow)} />;
}

/** The board of clocks: one face per prayer, the next one ringed. */
export function ClockBoard({ times, holdsJumuah, initialNow }: P) {
  const { t } = useLang();
  const now = useNow(initialNow);
  const starts = dayStarts(now);
  const next = nextJamaat(times, holdsJumuah, now);
  const jumuah = times.jumuah ?? [];
  const faces: { slot: Slot; at: number | null; sub?: string }[] = PRAYERS.map((p) => {
    const v = times[p];
    const offset = v?.startsWith("+") ? Number(v.slice(1)) : null;
    return { slot: p, at: v ? resolveTime(v, starts) : null, sub: offset === null ? undefined : offset ? t("m.afterSunset", { n: offset }) : t("m.atSunset") };
  });
  faces.push({
    slot: "jumuah", at: jumuah[0] ? parseClock(jumuah[0].jamaat) : null,
    sub: holdsJumuah === false ? t("m.noJumuah") : jumuah.length
      ? [jumuah[0]!.talk && t("m.talk", { time: timeText(t, parseClock(jumuah[0]!.talk)!) }), ...jumuah.slice(1).map((j) => timeText(t, parseClock(j.jamaat)!))].filter(Boolean).join(" · ") : undefined,
  });
  return (
    <ul className="grid grid-cols-2 min-[20rem]:grid-cols-3 gap-x-2 gap-y-6 rounded-[14px] bg-cobalt px-3 py-6 text-center text-white sm:grid-cols-6 sm:px-5">
      {faces.map(({ slot, at, sub }) => {
        const isNext = next.slot === slot && next.at !== null;
        return (
          <li key={slot} className="flex flex-col items-center">
            <ClockFace minutes={at} next={isNext} />
            <span className="mt-2 font-semibold">{prayerName(t, slot)}</span>
            <span className={at === null ? "text-sm text-mist" : "num text-xl font-bold leading-tight"}>{at === null ? (slot === "jumuah" && sub ? sub : t(slot === "jumuah" ? "m.jumuahUnknown" : "m.notAdded")) : timeText(t, at)}</span>
            {at !== null && sub && <span className="text-xs text-mist">{sub}</span>}
          </li>
        );
      })}
    </ul>
  );
}

export function PrayerStarts({ initialNow }: { initialNow: string }) {
  const { t } = useLang();
  const s = dayStarts(useNow(initialNow));
  const rows: [Key, string][] = [
    ["prayer.fajr", timeText(t, s.fajr)], ["prayer.sunrise", timeText(t, s.sunrise)], ["prayer.dhuhr", timeText(t, s.dhuhr)],
    ["prayer.asr", t("m.asrBoth", { time: timeText(t, s.asr), hanafi: timeText(t, s.asrHanafi) })], ["prayer.maghrib", timeText(t, s.maghrib)], ["prayer.isha", timeText(t, s.isha)],
  ];
  return (
    <dl className="mt-3 divide-y divide-line">
      {rows.map(([k, v]) => <div key={k} className="flex flex-wrap justify-between gap-x-4 py-1.5"><dt className="text-soft">{t(k)}</dt><dd>{v}</dd></div>)}
    </dl>
  );
}

/** `seen` is a fingerprint of the times on this page, so a page left open cannot confirm newer ones. */
export function ConfirmTimes({ mosqueId, seen }: { mosqueId: string; seen: string }) {
  const { t } = useLang();
  const router = useRouter();
  const [busy, start] = useTransition();
  const [said, setSaid] = useState<{ ok: boolean; key: Key } | null>(null);
  const props = useStarted(busy);
  if (said?.ok) return <Arrived className="flex min-h-11 items-center gap-2 font-semibold text-turquoise"><Check aria-hidden className="size-5" />{t(said.key)}</Arrived>;
  return (
    <>
      <button type="button" className="btn btn-main" {...props} onClick={() => start(async () => { const r = await attempt(() => confirmTimes(mosqueId, seen)); setSaid(r.ok ? { ok: true, key: "m.confirmThanks" } : { ok: false, key: r.err }); })}>
        <Check aria-hidden className="size-5" />{t("m.confirm")}
      </button>
      {said && <p role="alert" className="text-brick">{t(said.key)}{said.key === "err.timesChanged" && <> <button type="button" className="link" onClick={() => { setSaid(null); router.refresh(); }}>{t("m.showNew")}</button></>}</p>}
    </>
  );
}

export function ShareButton({ text, url }: { text: string; url: string }) {
  const { t } = useLang();
  const [native, setNative] = useState(false);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- only the browser knows
  useEffect(() => setNative(typeof navigator.share === "function"), []);
  const inner = <><Share2 aria-hidden className="size-5" />{t("m.share")}</>;
  return native
    ? <button type="button" className="btn btn-plain" onClick={() => void navigator.share({ text, url }).catch(() => {})}>{inner}</button>
    : <a className="btn btn-plain" href={waLink(`${text} ${url}`)} target="_blank" rel="noreferrer">{inner}</a>;
}
