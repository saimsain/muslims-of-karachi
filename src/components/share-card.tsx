"use client";
import { Download, ImageIcon, Send } from "lucide-react";
import { useEffect, useState, useTransition } from "react";
import { useLang } from "@/i18n/client";

export type CardData = {
  slug: string; nameEn: string | null; nameUr: string | null; place: string; site: string; url: string; asOf: string; heading: string;
  /** One per clock: both names of the prayer, where the hands point, and what is written below. */
  faces: { en: string; ur: string; minutes: number | null; text: string }[];
};
const W = 1080, H = 1350, INK = "#13203a", COBALT = "#1c3f94", OCHRE = "#f0b429";

async function draw(d: CardData): Promise<Blob | null> {
  const css = getComputedStyle(document.documentElement);
  const latin = css.getPropertyValue("--font-anek") || "sans-serif", urdu = css.getPropertyValue("--font-nastaliq") || "serif";
  // Drawing does not wait for fonts by itself, and the Urdu one may not have been needed on the page yet.
  await Promise.all([document.fonts.load(`700 60px ${latin}`, "Aa1"), document.fonts.load(`700 60px ${urdu}`, "مسجد")]).catch(() => {});
  const canvas = document.createElement("canvas");
  canvas.width = W; canvas.height = H;
  const c = canvas.getContext("2d")!;
  const write = (s: string, x: number, y: number, size: number, colour: string, opt: { weight?: number; max?: number; ur?: boolean } = {}) => {
    const ur = opt.ur ?? /[\u0600-\u06ff]/.test(s), max = opt.max ?? W - 120;
    c.direction = ur ? "rtl" : "ltr"; c.textAlign = "center"; c.textBaseline = "alphabetic"; c.fillStyle = colour;
    const font = (px: number) => `${opt.weight ?? 600} ${px}px ${ur ? `${urdu}, ${latin}` : `${latin}, ${urdu}`}`;
    c.font = font(size);
    const wide = c.measureText(s).width;
    if (wide > max) c.font = font(Math.max(20, Math.floor((size * max) / wide)));
    c.fillText(s, x, y, max);
  };
  c.fillStyle = COBALT; c.fillRect(0, 0, W, H);
  // Whichever names we have, the Urdu one first, as on a mosque's own board.
  const names = [d.nameUr, d.nameEn].filter((n): n is string => !!n);
  if (names.length === 2) { write(names[0]!, W / 2, 130, 66, "#fff", { weight: 700 }); write(names[1]!, W / 2, 245, 48, "#fff", { weight: 650 }); }
  else write(names[0] ?? "", W / 2, 185, 66, "#fff", { weight: 700 });
  write(d.place, W / 2, 305, 34, "#d3def6", { weight: 500 });
  c.fillStyle = OCHRE; c.fillRect(W / 2 - 60, 340, 120, 6);
  write(d.heading, W / 2, 412, 38, "#fff");
  d.faces.forEach((f, i) => {
    const x = 200 + (i % 3) * 340, y = 550 + Math.floor(i / 3) * 370, r = 92;
    c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2);
    c.fillStyle = f.minutes === null ? "#2b4fa5" : "#fff"; c.fill();
    c.lineWidth = 6; c.strokeStyle = f.minutes === null ? "#6d8bd0" : "#b9cbea"; c.stroke();
    c.lineCap = "round";
    for (let k = 0; k < 12; k++) {
      const a = (k * Math.PI) / 6;
      c.beginPath(); c.moveTo(x + Math.sin(a) * r * (k % 3 ? 0.8 : 0.72), y - Math.cos(a) * r * (k % 3 ? 0.8 : 0.72)); c.lineTo(x + Math.sin(a) * r * 0.88, y - Math.cos(a) * r * 0.88);
      c.lineWidth = k % 3 ? 3 : 6; c.strokeStyle = f.minutes === null ? "#8ba4dc" : COBALT; c.stroke();
    }
    if (f.minutes !== null) for (const [deg, len, w] of [[(f.minutes % 720) / 2, 0.44, 10], [(f.minutes % 60) * 6, 0.66, 6]] as const) {
      const a = (deg * Math.PI) / 180;
      c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.sin(a) * r * len, y - Math.cos(a) * r * len); c.lineWidth = w; c.strokeStyle = INK; c.stroke();
    }
    write(f.ur, x + 72, y + 158, 36, "#fff", { max: 130, ur: true }); write(f.en, x - 62, y + 154, 34, "#fff", { max: 150 });
    write(f.text, x, y + 214, 46, f.minutes === null ? "#d3def6" : OCHRE, { weight: 700, max: 320 });
  });
  c.fillStyle = "#fff"; c.fillRect(0, H - 160, W, 160);
  write(d.asOf, W / 2, H - 96, 32, INK);
  write(d.site, W / 2, H - 40, 30, COBALT, { ur: false });
  return new Promise((ok) => canvas.toBlob(ok, "image/png"));
}

/** Makes a picture of the times on the visitor's own phone, to send to a WhatsApp group. */
export function ShareCard({ data }: { data: CardData }) {
  const { t } = useLang();
  const [busy, start] = useTransition();
  const [made, setMade] = useState<{ url: string; file: File; canSend: boolean; from: string } | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => () => { if (made) URL.revokeObjectURL(made.url); }, [made]);
  const from = JSON.stringify(data);
  const make = () => start(async () => {
    setFailed(false);
    const blob = await draw(data).catch(() => null);
    if (!blob) return setFailed(true);
    const file = new File([blob], `${data.slug}.png`, { type: "image/png" });
    setMade({ url: URL.createObjectURL(blob), file, from, canSend: !!navigator.canShare?.({ files: [file] }) });
  });
  // A picture made before the times changed is not offered any more.
  if (!made || made.from !== from) return <div><button type="button" className="btn btn-plain" disabled={busy} onClick={make}><ImageIcon aria-hidden className="size-5" />{t("share.make")}</button>{failed && <p role="alert" className="mt-2 text-brick">{t("err.generic")}</p>}</div>;
  return (
    <div className="basis-full">
      {/* eslint-disable-next-line @next/next/no-img-element -- made on this phone a moment ago */}
      <img src={made.url} alt={t("share.alt")} width={W} height={H} className="h-auto w-72 max-w-full rounded-[10px]" />
      <div className="mt-3 flex flex-wrap gap-2">
        {made.canSend && <button type="button" className="btn btn-main" onClick={() => void navigator.share({ files: [made.file], text: data.url }).catch(() => {})}><Send aria-hidden className="size-5" />{t("share.send")}</button>}
        <a className={`btn ${made.canSend ? "btn-plain" : "btn-main"}`} href={made.url} download={made.file.name}><Download aria-hidden className="size-5" />{t("share.save")}</a>
      </div>
      {!made.canSend && <p className="mt-2 text-sm text-soft">{t("share.nothing")}</p>}
    </div>
  );
}
