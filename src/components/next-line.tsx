"use client";
import { useLang } from "@/i18n/client";
import { inText, prayerName, timeText } from "@/i18n/format";
import { type JamaatTimes, nextJamaat } from "@/lib/times";

/** "Asr jamaat 4:30 pm · in 25 min", or a plain statement that the time is not known. */
export function NextLine({ times, jumuah, now, old }: { times?: JamaatTimes; jumuah?: boolean | null; now: Date; old?: boolean }) {
  const { t } = useLang();
  const n = nextJamaat(times ?? {}, jumuah ?? null, now);
  const prayer = prayerName(t, n.slot);
  if (n.at === null) return <span className="text-soft">{n.slot === "jumuah" && !jumuah ? t("card.jumuahUnknown") : t("card.noTime", { prayer })}</span>;
  return (
    <span className="font-semibold text-turquoise">
      {t("card.jamaatAt", { prayer, time: timeText(t, n.at) })}
      <span className="font-normal text-soft"> · {n.tomorrow ? t("time.tomorrow") : inText(t, n.inMinutes!)}{old && ` · ${t("card.old")}`}</span>
    </span>
  );
}
