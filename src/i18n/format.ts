import { clock12, daysSince, type Slot } from "@/lib/times";
import type { Key, T } from ".";

export const prayerName = (t: T, slot: Slot) => t(`prayer.${slot}` as Key);
export const timeText = (t: T, min: number) => {
  const c = clock12(min);
  return `${c.text} ${t(c.pm ? "time.pm" : "time.am")}`.trim();
};
export const inText = (t: T, min: number) =>
  min < 1 ? t("time.now") : min < 60 ? t("time.inMin", { n: min }) : t("time.inHours", { h: Math.floor(min / 60), m: min % 60 });
export const agoText = (t: T, date: Date | string, now: Date) => {
  const n = daysSince(date, now);
  return n === 0 ? t("time.today") : n === 1 ? t("time.yesterday") : t("time.daysAgo", { n });
};
export const distanceText = (t: T, m: number) =>
  m < 950 ? t("card.m", { n: Math.max(10, Math.round(m / 10) * 10) }) : t("card.km", { n: (m / 1000).toFixed(m < 9950 ? 1 : 0) });
