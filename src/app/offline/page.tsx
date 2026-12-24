import Link from "next/link";
import { Narrow } from "@/components/narrow";
import { getT } from "@/i18n/server";
export default async function Offline() { const { t } = await getT(); return <Narrow title={t("offline.title")} intro={t("offline.body")}><Link className="btn btn-main" href="/">{t("nav.find")}</Link></Narrow>; }
