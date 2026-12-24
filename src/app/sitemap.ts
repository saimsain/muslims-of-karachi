import type { MetadataRoute } from "next";
import { getDb } from "@/db";
import { SITE_URL } from "@/lib/site";
import { listMosques, townCounts } from "@/server/mosques";
export const dynamic = "force-dynamic";
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const db = await getDb();
  const [all, towns] = await Promise.all([listMosques(db), townCounts(db)]);
  return [...["/", "/about", "/towns"].map((p) => ({ url: SITE_URL + p })), ...towns.filter((x) => x.town).map((x) => ({ url: `${SITE_URL}/towns/${encodeURIComponent(x.town!)}` })), ...all.map((m) => ({ url: `${SITE_URL}/m/${m.slug}` }))];
}
