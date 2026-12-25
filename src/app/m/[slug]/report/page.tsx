import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Narrow } from "@/components/narrow";
import { ReportForm } from "@/components/small-forms";
import { getDb } from "@/db";
import { nameIn } from "@/i18n";
import { getT } from "@/i18n/server";
import { placeText } from "@/lib/urdu-places";
import { mosqueBySlug } from "@/server/mosques";

export async function generateMetadata(): Promise<Metadata> { return { title: (await getT()).t("report.title"), robots: { index: false } }; }
export default async function Report({ params }: PageProps<"/m/[slug]/report">) {
  const m = await mosqueBySlug(await getDb(), decodeURIComponent((await params).slug));
  if (!m) notFound();
  const { t, lang } = await getT();
  return <Narrow title={t("report.title")} intro={[nameIn(lang, m), placeText(lang, m.area)].filter(Boolean).join(", ")}><ReportForm mosqueId={m.id} back={`/m/${m.slug}`} /></Narrow>;
}
