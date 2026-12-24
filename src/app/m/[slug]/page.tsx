import { BadgeCheck, Camera, Globe, Navigation, Pencil, Phone } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import { Footer } from "@/components/footer";
import { MosqueName, OtherName } from "@/components/names";
import { ClockBoard, ConfirmTimes, NextJamaat, PrayerStarts, ShareButton } from "@/components/profile-live";
import { getDb } from "@/db";
import { nameIn } from "@/i18n";
import { agoText, distanceText } from "@/i18n/format";
import { getT } from "@/i18n/server";
import { directionsUrl, metresBetween } from "@/lib/listing";
import { stable } from "@/lib/mosque-fields";
import { SITE_URL, WHATSAPP, waLink } from "@/lib/site";
import { daysSince, hasTimes, outOfSeason, STALE_DAYS, timesAge } from "@/lib/times";
import { mosqueBySlug, nearbyMosques, season } from "@/server/mosques";

const find = cache(async (slug: string) => mosqueBySlug(await getDb(), decodeURIComponent(slug)));

export async function generateMetadata({ params }: PageProps<"/m/[slug]">): Promise<Metadata> {
  const [m, { t, lang }] = await Promise.all([find((await params).slug), getT()]);
  if (!m) return { title: t("notFound.title") };
  const place = [m.area, m.town].filter(Boolean).join(", ");
  return { title: [nameIn(lang, m), m.area].filter(Boolean).join(", "), description: `${nameIn(lang, m)}, ${place}. ${t("site.tagline")}.`, alternates: { canonical: `/m/${m.slug}` } };
}

export default async function MosquePage({ params }: PageProps<"/m/[slug]">) {
  const m = await find((await params).slug);
  if (!m) notFound();
  const db = await getDb();
  const [{ t, lang }, { ramadan, since }, others] = await Promise.all([getT(), season(db), nearbyMosques(db, m)]);
  const now = new Date(), iso = now.toISOString();
  const name = nameIn(lang, m), here = { lat: m.latitude, lng: m.longitude };
  const near = others.map((x) => ({ x, d: metresBetween(here, { lat: x.latitude, lng: x.longitude }) }));
  const known = hasTimes(m.times);
  // Warnings go by the oldest time on the board, so correcting one prayer does not vouch for the rest.
  const age = timesAge(m);
  const warning = !age ? null : since && age.oldest < since ? t(ramadan ? "m.ramadan" : "m.afterRamadan") : outOfSeason(m.times, now) || daysSince(age.oldest, now) > STALE_DAYS ? t("m.stale") : null;
  const when = !age ? null : daysSince(age.oldest, now) !== daysSince(age.newest, now) ? t("m.updatedPart", { when: agoText(t, age.newest, now), old: agoText(t, age.oldest, now) })
    : t(m.timesConfirmedAt ? "m.confirmed" : "m.updated", { when: agoText(t, age.oldest, now) });
  const url = `${SITE_URL}/m/${m.slug}`;
  const yesNo = (v: boolean | null) => (v === null ? <span className="text-soft">{t("m.unknown")}</span> : t(v ? "m.yes" : "m.no"));
  const facts: [string, React.ReactNode][] = [
    [t("m.address"), [m.address, m.area, m.town !== m.area && m.town].filter(Boolean).join(", ") || <span key="u" className="text-soft">{t("m.unknown")}</span>],
    [t("m.jumuah"), yesNo(m.holdsJumuah)],
    ...(m.jumuahLanguage ? [[t("m.language"), m.jumuahLanguage] as [string, React.ReactNode]] : []),
    [t("m.women"), <>{yesNo(m.womensSpace)}{m.womensNote && <span className="block text-sm text-soft" dir="auto">{m.womensNote}</span>}</>],
    [t("m.parking"), yesNo(m.parking)], [t("m.wheelchair"), yesNo(m.wheelchair)],
  ];
  return (
    <>
      <article className="page pt-8">
        <header>
          <h1 className="text-3xl sm:text-4xl"><MosqueName m={m} lang={lang} /></h1>
          <OtherName m={m} lang={lang} className="mt-1 text-xl text-soft" />
          <p className="mt-2 text-lg text-soft">{[m.area, m.town !== m.area && m.town].filter(Boolean).join(", ")}</p>
          {m.fromGoogle && !m.isVerified && <p className="mt-3 rounded-lg bg-ochre-pale p-3"><b>{t("m.google")}</b> {t("m.googleHelp")} <Link className="link" href={`/m/${m.slug}/report`}>{t("m.report")}</Link></p>}
          {known && <p className="mt-2 text-lg"><NextJamaat times={m.times} holdsJumuah={m.holdsJumuah} initialNow={iso} /></p>}
          <div className="mt-5 flex flex-wrap gap-2">
            <a className="btn btn-main" href={directionsUrl(here)} target="_blank" rel="noreferrer"><Navigation aria-hidden className="size-5" />{t("m.directions")}</a>
            {m.phone && <a className="btn btn-plain" href={`tel:${m.phone}`}><Phone aria-hidden className="size-5" />{t("m.call")}</a>}
            {m.website && <a className="btn btn-plain" href={m.website} target="_blank" rel="noreferrer nofollow ugc"><Globe aria-hidden className="size-5" />{t("m.website")}</a>}
            <ShareButton text={t("m.shareText", { name, area: m.area ?? m.town ?? "" })} url={url} />
          </div>
        </header>

        <section className="mt-9" aria-labelledby="times">
          <h2 id="times" className="mb-3 text-xl">{t("m.jamaatTimes")}</h2>
          <ClockBoard times={m.times} holdsJumuah={m.holdsJumuah} initialNow={iso} />
          {known ? (
            <div className="mt-4">
              <p className="text-soft">{when}</p>
              {warning && <p className="mt-2 rounded-lg bg-ochre-pale p-3">{warning}</p>}
              <div className="mt-3 flex flex-wrap items-center gap-2"><ConfirmTimes key={stable(m.times)} mosqueId={m.id} seen={stable(m.times)} /><Link className="btn btn-plain" href={`/m/${m.slug}/correct`}><Pencil aria-hidden className="size-4" />{t("m.fix")}</Link></div>
            </div>
          ) : (
            <div className="mt-4"><p>{t("m.noTimes")}</p>
              <div className="mt-3 flex flex-wrap gap-2"><Link className="btn btn-main" href={`/m/${m.slug}/correct`}>{t("m.addTimes")}</Link>
                {WHATSAPP && <a className="btn btn-plain" href={waLink(t("m.photoText", { name, url }), WHATSAPP)} target="_blank" rel="noreferrer"><Camera aria-hidden className="size-5" />{t("m.photo")}</a>}</div>
            </div>
          )}
        </section>

        <div className="mt-10 grid items-start gap-6 md:grid-cols-2">
          <section className="card p-5" aria-labelledby="facts">
            <h2 id="facts" className="text-xl">{t("m.about")}</h2>
            <dl className="mt-3 divide-y divide-line">{facts.map(([k, v]) => <div key={k} className="grid grid-cols-[2fr_3fr] gap-4 py-2"><dt className="text-soft">{k}</dt><dd dir="auto">{v}</dd></div>)}</dl>
            {m.notes && <><h3 className="mt-4 font-semibold">{t("m.notes")}</h3><p className="mt-1 whitespace-pre-line" dir="auto">{m.notes}</p></>}
            <p className="mt-4 flex gap-4 text-sm"><Link className="link" href={`/m/${m.slug}/correct`}>{t("m.fix")}</Link><Link className="link" href={`/m/${m.slug}/report`}>{t("m.report")}</Link></p>
          </section>
          <section className="card p-5" aria-labelledby="starts">
            <h2 id="starts" className="text-xl">{t("m.starts")}</h2>
            <p className="mt-1 text-sm text-soft">{t("m.startsHelp")}</p>
            <PrayerStarts initialNow={iso} />
          </section>
        </div>

        {m.isVerified ? (
          <p className="mt-6 flex items-start gap-2"><BadgeCheck aria-hidden className="mt-0.5 size-5 shrink-0 text-turquoise" /><span><b>{t("m.verified")}.</b> {t("m.verifiedHelp")}</span></p>
        ) : (
          <section className="mt-6 flex flex-wrap items-center justify-between gap-4 rounded-[10px] bg-turquoise-pale p-5">
            <div className="max-w-xl"><h2 className="text-lg">{t("m.claimTitle")}</h2><p className="mt-1">{t("m.claimBody")}</p><p className="mt-1 text-sm text-soft">{t("m.unclaimedHelp")}</p></div>
            <Link className="btn btn-main" href={`/m/${m.slug}/claim`}>{t("m.claim")}</Link>
          </section>
        )}

        <section className="mt-10" aria-labelledby="near">
          <h2 id="near" className="text-xl">{t("m.nearby")}</h2>
          <ul className="card mt-3 divide-y divide-line">{near.map(({ x, d }) => (
            <li key={x.id}><Link href={`/m/${x.slug}`} prefetch={false} className="flex items-baseline justify-between gap-3 px-5 py-3 hover:text-cobalt"><span><MosqueName m={x} lang={lang} /> <span className="text-sm text-soft">{x.area}</span></span><span className="shrink-0 text-sm text-soft">{distanceText(t, d)}</span></Link></li>
          ))}</ul>
          {m.fromOsm && <p className="mt-3 text-sm text-soft">{t("m.osm")}</p>}
        </section>
      </article>
      <Footer />
    </>
  );
}
