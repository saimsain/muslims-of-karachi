"use client";
import { useState, useTransition } from "react";
import type { Key } from "@/i18n";
import { makeResetLink } from "@/server/actions";
import { attempt } from "./attempt";
import { Field, Problem } from "./form-bits";
export function ResetMaker() {
  const [contact, setContact] = useState("");
  const [url, setUrl] = useState("");
  const [err, setErr] = useState<Key | null>(null);
  const [busy, start] = useTransition();
  return (
    <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); setErr(null); setUrl(""); start(async () => { const r = await attempt(() => makeResetLink(contact)); if (r.ok) setUrl(`${location.origin}/reset/${r.data}`); else setErr(r.err); }); }}>
      <Field label="Their mobile number or email" help="Call the person back on the number you already have before sending a link. It works once, for 24 hours.">{(a) => <input {...a} className="field" value={contact} onChange={(e) => setContact(e.target.value)} />}</Field>
      <button className="btn btn-plain" disabled={busy || !contact}>Make reset link</button><Problem err={err} />
      {url && <input readOnly aria-label="Reset link" className="field" value={url} onFocus={(e) => e.target.select()} />}
    </form>
  );
}
