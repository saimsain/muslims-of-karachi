"use client";
import { useLang } from "@/i18n/client";
export default function ErrorPage({ retry }: { retry: () => void }) { const { t } = useLang(); return <div className="page max-w-2xl py-16"><h1 className="text-2xl">{t("err.generic")}</h1><button type="button" className="btn btn-main mt-5" onClick={() => retry()}>{t("home.retry")}</button></div>; }
