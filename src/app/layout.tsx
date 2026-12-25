import type { Metadata, Viewport } from "next";
import { Anek_Latin, Noto_Nastaliq_Urdu } from "next/font/google";
import localFont from "next/font/local";
import { Header } from "@/components/header";
import { RegisterServiceWorker } from "@/components/register-sw";
import { dictionaries } from "@/i18n";
import { LangProvider } from "@/i18n/client";
import { getT } from "@/i18n/server";
import { SITE_URL } from "@/lib/site";
import "./globals.css";

const anek = Anek_Latin({ subsets: ["latin", "latin-ext"], variable: "--font-anek", display: "swap", adjustFontFallback: false }); // globals.css has a stand-in that leaves Urdu alone.
// Only Urdu readers need this large font at once, so it is not preloaded for everyone.
const nastaliq = Noto_Nastaliq_Urdu({ subsets: ["arabic"], variable: "--font-nastaliq", display: "swap", preload: false });
// The four letters of "اردو" from the same font: the button is on every English page, and the whole font is 240 KB.
const urduLabel = localFont({ src: "../fonts/urdu-label.woff2", variable: "--font-urdu-label", display: "swap", preload: false, adjustFontFallback: false });

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return {
    metadataBase: new URL(SITE_URL),
    title: { default: `${t("site.name")}: ${t("site.tagline")}`, template: `%s · ${t("site.name")}` },
    description: t("site.description"),
    openGraph: { type: "website", siteName: t("site.name") },
    appleWebApp: { capable: true, title: t("site.name") },
  };
}
export const viewport: Viewport = { themeColor: "#1c3f94", width: "device-width", initialScale: 1 };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const { lang } = await getT();
  return (
    <html lang={lang} dir={lang === "ur" ? "rtl" : "ltr"} className={`${anek.variable} ${nastaliq.variable} ${urduLabel.variable}`}>
      <body>
        <LangProvider lang={lang} dict={dictionaries[lang]}>
          <Header />
          <main id="main">{children}</main>
          <RegisterServiceWorker />
        </LangProvider>
      </body>
    </html>
  );
}
