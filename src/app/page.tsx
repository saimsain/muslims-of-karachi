import { Explorer } from "@/components/explorer";
import { getDb } from "@/db";
import { FILTERS, toListing } from "@/lib/listing";
import { firstMosques, season, townCounts } from "@/server/mosques";

export default async function Home({ searchParams }: PageProps<"/">) {
  const p = await searchParams;
  const db = await getDb(), [all, first, { since }] = await Promise.all([townCounts(db), firstMosques(db), season(db)]);
  const towns = all.filter((x): x is { town: string; n: number } => !!x.town);
  const one = (v: string | string[] | undefined) => (typeof v === "string" ? v.slice(0, 80) : "");
  const asked = one(p.has).split(",");
  return (
    <Explorer first={first.map((m) => toListing(m, since))} initialNow={new Date().toISOString()} towns={towns} total={all.reduce((s, x) => s + x.n, 0)}
      initial={{ q: one(p.q), town: towns.some((x) => x.town === p.town) ? one(p.town) : "", filters: FILTERS.filter((f) => asked.includes(f)) }} />
  );
}
