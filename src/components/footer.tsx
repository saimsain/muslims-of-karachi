import Link from "next/link";
import { getT } from "@/i18n/server";
import { WHATSAPP, waLink } from "@/lib/site";
export async function Footer() {
  const { t } = await getT();
  return (
    <footer className="mt-16 border-t border-line bg-paper">
      <div className="page flex flex-wrap items-center justify-between gap-x-6 py-3 text-sm text-soft">
        <a href="https://www.openstreetmap.org/copyright" className="tap hover:text-cobalt">{t("footer.data")}</a><span>{t("footer.google")}</span>
        <nav className="flex flex-wrap gap-x-5"><Link className="tap hover:text-cobalt" href="/towns">{t("town.all")}</Link><Link className="tap hover:text-cobalt" href="/about">{t("nav.about")}</Link><Link className="tap hover:text-cobalt" href="/about#privacy">{t("footer.privacy")}</Link>{WHATSAPP && <a className="tap hover:text-cobalt" target="_blank" rel="noreferrer" href={waLink(t("nav.contactText"), WHATSAPP)}>{t("nav.contact")}</a>}</nav>
      </div>
    </footer>
  );
}
