import type { Metadata } from "next";
import Link from "next/link";
import { Narrow } from "@/components/narrow";
import { getDb } from "@/db";
import { getT } from "@/i18n/server";
import { placeText } from "@/lib/urdu-places";
import { townCounts } from "@/server/mosques";
export async function generateMetadata(): Promise<Metadata> { return { title: (await getT()).t("town.all") }; }
export default async function Towns() {
  const { t, lang } = await getT(), towns = (await townCounts(await getDb())).filter((x) => x.town);
  return <Narrow title={t("town.all")}><ul className="card grid divide-line sm:grid-cols-2">{towns.map((x) => <li key={x.town} className="border-b border-line"><Link className="flex justify-between px-5 py-3 hover:text-cobalt" href={`/towns/${encodeURIComponent(x.town!)}`}><span>{placeText(lang, x.town)}</span><span className="text-soft">{x.n}</span></Link></li>)}</ul></Narrow>;
}
