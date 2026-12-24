import Link from "next/link";
import { getT } from "@/i18n/server";
import { WHATSAPP, waLink } from "@/lib/site";
export async function Footer() {
  const { t } = await getT();
  return (
    <footer className="mt-16 border-t border-line bg-paper">
      <div className="page flex flex-wrap items-center justify-between gap-x-6 gap-y-2 py-5 text-sm text-soft">
        <a href="https://www.openstreetmap.org/copyright" className="hover:text-cobalt">{t("footer.data")}</a><span>{t("footer.google")}</span>
        <nav className="flex flex-wrap gap-x-5 gap-y-2"><Link className="hover:text-cobalt" href="/towns">{t("town.all")}</Link><Link className="hover:text-cobalt" href="/about">{t("nav.about")}</Link><Link className="hover:text-cobalt" href="/about#privacy">{t("footer.privacy")}</Link>{WHATSAPP && <a className="hover:text-cobalt" target="_blank" rel="noreferrer" href={waLink(t("nav.contactText"), WHATSAPP)}>{t("nav.contact")}</a>}</nav>
      </div>
    </footer>
  );
}
