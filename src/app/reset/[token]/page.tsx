import type { Metadata } from "next";
import Link from "next/link";
import { Narrow } from "@/components/narrow";
import { ResetForm } from "@/components/small-forms";
import { getDb } from "@/db";
import { getT } from "@/i18n/server";
import { resetIsOpen } from "@/server/accounts";
export const metadata: Metadata = { robots: { index: false }, referrer: "no-referrer" };
export default async function Reset({ params }: PageProps<"/reset/[token]">) {
  const { token } = await params, { t } = await getT();
  return <Narrow><div className="mx-auto max-w-md">{(await resetIsOpen(await getDb(), token)) ? <ResetForm token={token} /> : <div className="card space-y-4 p-6"><p className="text-lg">{t("auth.resetGone")}</p><Link className="btn btn-main" href="/forgot">{t("auth.forgotTitle")}</Link></div>}</div></Narrow>;
}
