import Link from "next/link";
import { Narrow } from "@/components/narrow";
import { getT } from "@/i18n/server";
export default async function NotFound() { const { t } = await getT(); return <Narrow title={t("notFound.title")} intro={t("notFound.body")}><Link className="btn btn-main" href="/">{t("nav.find")}</Link></Narrow>; }
