"use client";
import { Menu as Icon, X } from "lucide-react";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { useLang } from "@/i18n/client";
/** The small-screen menu. It closes by itself when the page changes. */
export function Menu({ children }: { children: React.ReactNode }) {
  const path = usePathname(), { t } = useLang();
  const [openOn, setOpenOn] = useState<string | null>(null);
  const open = openOn === path;
  return (
    <div className="md:hidden">
      <button type="button" aria-expanded={open} aria-label={t("nav.menu")} className="grid size-11 place-items-center" onClick={() => setOpenOn(open ? null : path)}>{open ? <X aria-hidden /> : <Icon aria-hidden />}</button>
      {open && <div className="absolute inset-x-0 top-full border-b border-line bg-paper p-2 shadow-lg">{children}</div>}
    </div>
  );
}
