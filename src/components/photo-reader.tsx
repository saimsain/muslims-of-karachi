"use client";
import { Camera, ImageUp, type LucideIcon } from "lucide-react";
import { useEffect, useId, useState, useTransition } from "react";
import type { Key } from "@/i18n";
import { useLang } from "@/i18n/client";
import { prayerName, timeText } from "@/i18n/format";
import { dayStarts, type JamaatTimes, resolveTime, SLOTS } from "@/lib/times";
import { readTimesPhoto } from "@/server/actions";
import { attempt } from "./attempt";
import { Problem } from "./form-bits";

const SIDE = 1600, MAX_BYTES = 900_000;
/** A smaller copy, drawn afresh. That also leaves behind where and when the photo was taken. */
async function shrink(file: File): Promise<Blob | null> {
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" }).catch(() => null);
  if (!bitmap) return null;
  try {
    for (const [side, quality] of [[SIDE, 0.85], [SIDE, 0.65], [1200, 0.6]] as const) {
      const scale = Math.min(1, side / Math.max(bitmap.width, bitmap.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(bitmap.width * scale)); canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, "image/jpeg", quality));
      if (blob && blob.size <= MAX_BYTES) return blob;
    }
    return null;
  } finally { bitmap.close(); }
}

/** `camera` opens the camera itself. Without it many phones offer only photos already taken. */
function Picker({ camera, busy, help, icon: Icon, children, onPick }: { camera?: boolean; busy: boolean; help: string; icon: LucideIcon; children: React.ReactNode; onPick: (f: File | undefined) => void }) {
  const id = useId();
  return (
    <span className="relative">
      <input id={id} type="file" className="peer sr-only" disabled={busy} aria-describedby={help} {...(camera ? { accept: "image/*", capture: "environment" } : { accept: "image/jpeg,image/png,image/webp" })} onChange={(e) => { onPick(e.target.files?.[0]); e.target.value = ""; }} />
      <label htmlFor={id} className={`btn ${camera ? "btn-main" : "btn-plain"} cursor-pointer peer-focus-visible:shadow-[0_0_0_2px_#fff,0_0_0_5px_var(--color-cobalt-deep),0_0_0_7px_var(--color-ochre)] ${busy ? "pointer-events-none opacity-60" : ""}`}><Icon aria-hidden className="size-5" />{children}</label>
    </span>
  );
}

/** Fills in the times from a photo of the mosque's board. Nothing is sent for checking until the person has looked them over. */
export function PhotoReader({ jumuahs, onRead }: { /** How many are in the form now. */ jumuahs: number; onRead: (t: JamaatTimes) => void }) {
  const { t } = useLang();
  const id = useId();
  const [busy, start] = useTransition();
  const [err, setErr] = useState<Key | null>(null);
  const [shown, setShown] = useState<string | null>(null);
  const [read, setRead] = useState<JamaatTimes | null>(null);
  const [odd, setOdd] = useState<string | null>(null);
  useEffect(() => () => { if (shown) URL.revokeObjectURL(shown); }, [shown]);
  const pick = (file: File | undefined) => {
    if (!file) return;
    setErr(null); setRead(null); setShown(null);
    start(async () => {
      const small = await shrink(file);
      if (!small) return setErr("err.photoFile");
      setShown(URL.createObjectURL(small));
      const form = new FormData();
      form.set("photo", new File([small], "board.jpg", { type: "image/jpeg" }));
      const r = await attempt(() => readTimesPhoto(form));
      if (!r.ok) return setErr(r.err);
      setRead(r.data.times); setOdd(r.data.odd); onRead(r.data.times);
    });
  };
  const missing = read && SLOTS.filter((s) => !read[s]?.length);
  const names = (slots: readonly (typeof SLOTS)[number][]) => slots.map((s) => prayerName(t, s)).join(t("photo.comma"));
  return (
    <div className="space-y-3 rounded-[10px] bg-turquoise-pale p-4">
      <div className="flex flex-wrap gap-2">
        <Picker camera busy={busy} help={`${id}-help`} icon={Camera} onPick={pick}>{t("photo.take")}</Picker>
        <Picker busy={busy} help={`${id}-help`} icon={ImageUp} onPick={pick}>{t("photo.choose")}</Picker>
      </div>
      <p id={`${id}-help`} className="text-sm">{t("photo.help")}</p>
      {/* eslint-disable-next-line @next/next/no-img-element -- a picture still on the visitor's own phone */}
      {shown && <img src={shown} alt={t("photo.alt")} className="max-h-80 max-w-full rounded-lg" />}
      <div role="status" className="space-y-1">
        {busy && <p className="font-semibold">{t("photo.reading")}</p>}
        {read && <>
          <p className="font-semibold">{t("photo.done", { read: names(SLOTS.filter((s) => read[s]?.length)) })}</p>
          {read.maghrib && <p>{t("photo.maghrib", { n: Number(read.maghrib.slice(1)), time: timeText(t, resolveTime(read.maghrib, dayStarts(new Date()))!) })}</p>}
          {odd && <p className="font-semibold">{t("photo.old", { board: timeText(t, resolveTime(odd, dayStarts(new Date()))!), sunset: timeText(t, dayStarts(new Date()).maghrib) })}</p>}
          {read.jumuah && jumuahs > read.jumuah.length && <p>{t("photo.jumuah")}</p>}
          {missing!.length > 0 && <p>{t("photo.missing", { missing: names(missing!) })}</p>}
        </>}
      </div>
      <Problem err={err} />
    </div>
  );
}
