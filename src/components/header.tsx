import Link from "next/link";
import { getT } from "@/i18n/server";
import { getUser } from "@/server/session";
import { LangToggle, SignInLink, SignOut } from "./header-buttons";
import { Logo } from "./logo";
import { Menu } from "./menu";

export async function Header() {
  const [{ t }, user] = await Promise.all([getT(), getUser()]);
  const link = "flex min-h-11 items-center rounded-lg px-3 hover:bg-glaze hover:text-cobalt";
  const links = (
    <>
      <Link className={link} href="/add">{t("nav.add")}</Link>
      <Link className={link} href="/about">{t("nav.about")}</Link>
      {user?.role === "moderator" && <Link className={link} href="/moderate" prefetch={false}>{t("nav.moderate")}</Link>}
      {user ? <><Link className={link} href="/my-mosque">{t("nav.account")}</Link><SignOut className={link} /></> : <SignInLink className={link}>{t("nav.signIn")}</SignInLink>}
    </>
  );
  return (
    <header className="relative z-30 min-h-16 border-b border-line bg-paper print:hidden">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:start-2 focus:top-2 focus:z-50 focus:bg-paper focus:p-3">{t("nav.skip")}</a>
      <div className="flex min-h-[calc(4rem-1px)] items-center justify-between gap-2 px-4">
        <Link href="/" className="flex min-h-11 min-w-0 items-center gap-2.5 text-lg font-bold leading-tight text-cobalt-deep"><Logo />{t("site.name")}</Link>
        <nav className="flex shrink-0 items-center">
          <div className="hidden items-center md:flex">{links}</div>
          <LangToggle className={`${link} font-semibold text-cobalt`} />
          <Menu>{links}</Menu>
        </nav>
      </div>
    </header>
  );
}
