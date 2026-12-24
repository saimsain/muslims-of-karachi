"use client";
import { unstable_rethrow, useRouter } from "next/navigation";
import { useTransition } from "react";
import { useLang } from "@/i18n/client";
import { setLang, signOut } from "@/server/actions";
import { attempt } from "./attempt";

export function LangToggle({ className }: { className: string }) {
  const { lang, t } = useLang();
  const router = useRouter();
  const [busy, start] = useTransition();
  const other = lang === "en" ? "ur" : "en";
  return <button type="button" lang={other} disabled={busy} className={className} onClick={() => start(async () => { try { await setLang(other); router.refresh(); } catch (err) { unstable_rethrow(err); window.alert(t("err.offline")); } })}>{t("nav.language")}</button>;
}
export function SignOut({ className }: { className: string }) {
  const { t } = useLang();
  const router = useRouter();
  const [busy, start] = useTransition();
  return <button type="button" disabled={busy} className={className} onClick={() => start(async () => { const r = await attempt(signOut);
    if (!r.ok) return window.alert(t(r.err));
    // Pages kept for offline use still carry this person's menu.
    navigator.serviceWorker?.controller?.postMessage("forget pages");
    router.push("/"); router.refresh();
   })}>{t("nav.signOut")}</button>;
}
