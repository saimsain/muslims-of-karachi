import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import QRCode from "qrcode";
import { Logo } from "@/components/logo";
import { PrintButton } from "@/components/print-button";
import { getDb } from "@/db";
import { dictionaries, translator } from "@/i18n";
import { getT } from "@/i18n/server";
import { SITE_URL } from "@/lib/site";
import { mosqueBySlug } from "@/server/mosques";

export async function generateMetadata(): Promise<Metadata> { return { title: (await getT()).t("poster.title"), robots: { index: false } }; }
/** Smaller letters for a long name, so the rest still fits on the sheet. */
const size = (name: string, long: number, longer: number) => (name.length > longer ? "poster-longer" : name.length > long ? "poster-long" : "");
/** One A4 page for the mosque's notice board. It carries no times, so it never goes out of date. */
export default async function Poster({ params }: PageProps<"/m/[slug]/poster">) {
  const m = await mosqueBySlug(await getDb(), decodeURIComponent((await params).slug));
  if (!m) notFound();
  const { t } = await getT();
  const en = translator(dictionaries.en), ur = translator(dictionaries.ur);
  const url = `${SITE_URL}/m/${m.slug}`;
  const qr = (await QRCode.toString(url, { type: "svg", margin: 0, errorCorrectionLevel: "M", color: { dark: "#13203a", light: "#ffffff" } })).replace("<svg", '<svg aria-hidden="true"');
  return (
    <div className="page max-w-3xl py-8 print:m-0 print:max-w-none print:p-0">
      <style>{"@page{size:A4 portrait;margin:0}"}</style>
      <div className="mb-6 print:hidden">
        <h1 className="text-3xl">{t("poster.title")}</h1><p className="mt-2 text-lg text-soft">{t("poster.help")}</p>
        <div className="mt-4 flex flex-wrap gap-2"><PrintButton>{t("poster.print")}</PrintButton><Link className="btn btn-plain" href={`/m/${m.slug}`}>{t("suggest.back")}</Link></div>
        <p className="mt-2 text-sm text-soft">{t("share.nothing")}</p>
      </div>
      <div className="poster" data-testid="poster">
        <div className="poster-top">
          {m.nameUr && <p lang="ur" dir="rtl" className={`poster-ur ${size(m.nameUr, 25, 50)}`}>{m.nameUr}</p>}
          {m.nameEn && <p lang="en" dir="ltr" className={`poster-en ${size(m.nameEn, 34, 60)}`}>{m.nameEn}</p>}
        </div>
        <p lang="ur" dir="rtl" className="poster-say-ur">{ur("poster.say")}</p>
        <p lang="en" dir="ltr" className="poster-say-en">{en("poster.say")}</p>
        <div className="poster-qr" role="img" aria-label={url} dangerouslySetInnerHTML={{ __html: qr }} />
        <p lang="ur" dir="rtl" className="poster-how-ur">{ur("poster.how")}</p>
        <p lang="en" dir="ltr" className="poster-how-en">{en("poster.how")}</p>
        <p dir="ltr" className="poster-foot"><Logo size={22} /><span>{en("site.name")}</span><span>{SITE_URL.replace(/^https?:\/\//, "")}</span></p>
      </div>
    </div>
  );
}
