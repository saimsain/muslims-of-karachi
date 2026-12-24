"use client";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import type { Key } from "@/i18n";
import { useLang } from "@/i18n/client";
import * as actions from "@/server/actions";
import type { Result } from "@/server/actions";
import { attempt } from "./attempt";

/** Each button names one server action, so the page can describe it without passing functions to the browser. */
type Job =
  | { do: "suggestion"; id: string; yes: boolean } | { do: "claim"; id: string; yes: boolean } | { do: "status"; id: string; to: "published" | "hidden" }
  | { do: "revoke"; id: string; restore: boolean } | { do: "clearReview"; id: string } | { do: "ramadan"; on: boolean } | { do: "cancelInvite"; mosqueId: string; id: string };
const perform = (j: Job): Promise<Result<unknown>> => {
  switch (j.do) {
    case "suggestion": return actions.decideSuggestion(j.id, j.yes);
    case "claim": return actions.decideClaim(j.id, j.yes);
    case "status": return actions.setMosqueStatus(j.id, j.to);
    case "revoke": return actions.revokeMosque(j.id, j.restore);
    case "clearReview": return actions.clearReview(j.id);
    case "ramadan": return actions.setRamadan(j.on);
    case "cancelInvite": return actions.cancelInvite(j.mosqueId, j.id);
  }
};
export function Act({ job, kind = "plain", confirm, children }: { job: Job; kind?: "main" | "plain" | "danger"; confirm?: string; children: React.ReactNode }) {
  const { t } = useLang();
  const router = useRouter();
  const [busy, start] = useTransition();
  const [err, setErr] = useState<Key | null>(null);
  return (
    <span className="inline-flex flex-col gap-1">
      <button type="button" className={`btn btn-${kind}`} disabled={busy} onClick={() => { if (confirm && !window.confirm(confirm)) return; setErr(null); start(async () => { const r = await attempt(() => perform(job)); if (!r.ok) setErr(r.err); router.refresh(); }); }}>{children}</button>
      {err && <span role="alert" className="text-sm text-brick">{t(err)}</span>}
    </span>
  );
}
