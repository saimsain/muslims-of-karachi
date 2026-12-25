import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { MosqueName } from "@/components/names";
import { Narrow } from "@/components/narrow";
import { getDb } from "@/db";
import { getT } from "@/i18n/server";
import { placeText } from "@/lib/urdu-places";
import { mosquesInTown } from "@/server/mosques";
type P = PageProps<"/towns/[town]">;
export async function generateMetadata({ params }: P): Promise<Metadata> { const { t, lang } = await getT(); return { title: t("town.title", { town: placeText(lang, decodeURIComponent((await params).town)) }) }; }
/** A plain list for each town: works without scripts and lets search engines find every mosque. */
export default async function Town({ params }: P) {
  const town = decodeURIComponent((await params).town), { t, lang } = await getT(), list = await mosquesInTown(await getDb(), town);
  if (!list.length) notFound();
  return <Narrow title={t("town.title", { town: placeText(lang, town) })} intro={<>{t("home.count", { n: list.length })} · <Link className="link" href={`/?town=${encodeURIComponent(town)}`}>{t("home.map")}</Link></>}><ul className="card divide-y divide-line">{list.map((m) => <li key={m.id}><Link prefetch={false} className="block px-5 py-3 hover:text-cobalt" href={`/m/${m.slug}`}><MosqueName m={m} lang={lang} /> <span className="text-sm text-soft">{placeText(lang, m.area)}</span></Link></li>)}</ul></Narrow>;
}
