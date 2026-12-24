"use client";
import { useState, useTransition } from "react";
import { dictionaries, type Key, translator } from "@/i18n";
import { normalizePhone } from "@/lib/mosque-fields";
import { waLink } from "@/lib/site";
import { makeResetLink } from "@/server/actions";
import { attempt } from "./attempt";
import { Field, Problem } from "./form-bits";
/** Opens a message to the account's own number or email, so the link cannot go to somebody else by mistake. */
function sendTo(contact: string, link: string) {
  // In both languages, because the site does not know which one this person reads.
  const text = `${translator(dictionaries.ur)("mail.byHand")}\n\n${translator(dictionaries.en)("mail.byHand")}\n\n${link}`, phone = contact.includes("@") ? null : normalizePhone(contact);
  return phone ? waLink(text, phone.slice(1)) : `mailto:${encodeURIComponent(contact.trim())}?subject=${encodeURIComponent("Your new password link")}&body=${encodeURIComponent(text)}`;
}
export function ResetMaker() {
  const [contact, setContact] = useState("");
  const [url, setUrl] = useState("");
  const [made, setMade] = useState("");
  const [err, setErr] = useState<Key | null>(null);
  const [busy, start] = useTransition();
  return (
    <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); setErr(null); setUrl(""); start(async () => { const r = await attempt(() => makeResetLink(contact)); if (r.ok) { const link = `${location.origin}/reset/${r.data}`; setUrl(link); setMade(sendTo(contact, link)); } else setErr(r.err); }); }}>
      <Field label="Their mobile number or email" help="Send the link only to the number or email of the account itself, never to another one somebody gives you. It works once, for 24 hours.">{(a) => <input {...a} className="field" value={contact} onChange={(e) => { setContact(e.target.value); setUrl(""); }} />}</Field>
      <button className="btn btn-plain" disabled={busy || !contact}>Make reset link</button><Problem err={err} />
      {url && <input readOnly aria-label="Reset link" className="field" value={url} onFocus={(e) => e.target.select()} />}
      {url && made && <a className="btn btn-main" target="_blank" rel="noreferrer" href={made}>Send it to {contact}</a>}
    </form>
  );
}
