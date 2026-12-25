"use client";
import Link from "next/link";
import { useEffect, useId, useRef } from "react";
import type { Key } from "@/i18n";
import { useLang } from "@/i18n/client";
import { useEarly, useStarted } from "./early";

export function Field({ label, help, children }: { label: string; help?: string; children: (p: { id: string; "aria-describedby"?: string }) => React.ReactNode }) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="mb-1 block font-semibold">{label}</label>
      {children({ id, "aria-describedby": help ? `${id}-help` : undefined })}
      {help && <p id={`${id}-help`} className="mt-1 text-sm text-soft">{help}</p>}
    </div>
  );
}
/** What takes the place of something just pressed. It takes the focus too, so nobody loses their place. */
export function Arrived({ className, children }: { className?: string; children: React.ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => box.current?.focus(), []);
  return <div ref={box} tabIndex={-1} role="status" className={className}>{children}</div>;
}
/** Yes, no, or honestly not known. */
export function YesNo({ label, value, onChange }: { label: string; value: boolean | null; onChange: (v: boolean | null) => void }) {
  const { t } = useLang();
  const id = useId();
  return (
    <fieldset className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
      <legend className="float-start w-full font-semibold sm:w-auto">{label}</legend>
      <div className="flex gap-1.5">
        {([[true, "m.yes"], [false, "m.no"], [null, "m.unknown"]] as const).map(([v, k]) => (
          <label key={k} className={`flex min-h-11 cursor-pointer items-center rounded-lg border px-3.5 has-focus-visible:shadow-[0_0_0_2px_#fff,0_0_0_5px_var(--color-cobalt-deep),0_0_0_7px_var(--color-ochre)] ${value === v ? "border-cobalt bg-cobalt text-white" : "border-edge bg-paper"}`}>
            <input type="radio" className="sr-only" name={id} checked={value === v} onChange={() => onChange(v)} />{t(k)}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
export function Trap({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return <div aria-hidden="true" className="absolute -start-[9999px] h-px w-px overflow-hidden"><label>Company<input tabIndex={-1} autoComplete="off" name="company" value={value} onChange={(e) => onChange(e.target.value)} /></label></div>;
}
export function Problem({ err, more }: { err: Key | null; more?: string }) {
  const { t } = useLang();
  if (!err) return null;
  // Signing in opens apart, so that what was typed here is still here to send afterwards.
  return <p role="alert" className="rounded-lg bg-brick-pale p-3 font-semibold text-brick">{t(err)}{more && ` ${more}`}{err === "err.signInFirst" && <> <Link className="link" href="/sign-in" target="_blank">{t("nav.signIn")}</Link></>}{err === "err.updated" && <> <button type="button" className="link" onClick={() => location.reload()}>{t("err.reload")}</button></>}</p>;
}
export function Submit({ busy, children, disabled }: { busy: boolean; children: React.ReactNode; disabled?: boolean }) {
  const { t } = useLang();
  const button = useRef<HTMLButtonElement>(null), started = useStarted();
  useEarly(button);
  return <button ref={button} type="submit" className="btn btn-main w-full sm:w-auto" data-waiting={started ? undefined : ""} disabled={busy || disabled || !started}>{busy ? t("form.sending") : children}</button>;
}
