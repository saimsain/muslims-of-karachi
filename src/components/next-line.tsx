"use client";
import { useLang } from "@/i18n/client";
import { inText, prayerName, timeText } from "@/i18n/format";
import { reach, travel } from "@/lib/listing";
import { type JamaatTimes, nextJamaat } from "@/lib/times";

/**
 * "Asr jamaat 4:30 pm · in 25 min", or a plain statement that the time is not known.
 * With `metres`, how far away the reader is, it also says whether they can still make it.
 */
export function NextLine({ times, jumuah, now, old, metres }: { times?: JamaatTimes; jumuah?: boolean | null; now: Date; old?: boolean; metres?: number }) {
  const { t } = useLang();
  const n = nextJamaat(times ?? {}, jumuah ?? null, now);
  const prayer = prayerName(t, n.slot);
  // A second Jumuah may still be in reach when the first one is not.
  const r = metres === undefined || !times ? null : reach({ times, jumuah: jumuah ?? undefined }, metres, now);
  const unknown = n.at === null && <span className="block text-soft">{n.slot === "jumuah" && !jumuah ? t("card.jumuahUnknown") : t("card.noTime", { prayer })}</span>;
  // The one being prayed now is not known here, but a later one may be, and in reach.
  if (n.at === null && !r) return unknown;
  const go = metres === undefined ? null : travel(metres), late = !r && go && !n.tomorrow && n.inMinutes! < go.minutes;
  const at = r ?? { slot: n.slot, at: n.at!, inMinutes: n.inMinutes! };
  const line = (
    <span className="font-semibold text-turquoise">
      {t("card.jamaatAt", { prayer: prayerName(t, at.slot), time: timeText(t, at.at) })}
      <span className="font-normal text-soft"> · {n.tomorrow && !r ? t("time.tomorrow") : inText(t, at.inMinutes)}{r?.talk !== undefined && ` · ${t("m.talk", { time: timeText(t, r.talk) })}`}{old && ` · ${t("card.old")}`}</span>
    </span>
  );
  if (!r && !late) return line;
  return (
    <>
      {unknown}{line}
      <span className="block text-sm">
        {r ? <><b className={r.easy ? "font-semibold" : "rounded bg-ochre-pale px-1.5 font-semibold"}>{t(r.easy ? "catch.easy" : "catch.leave")}</b><span className="text-soft"> · {t(r.walk ? "catch.walk" : "catch.ride", { n: r.minutes })}</span></> : <span className="text-soft">{t("catch.late")}</span>}
      </span>
    </>
  );
}
