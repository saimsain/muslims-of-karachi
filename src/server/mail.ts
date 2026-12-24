import nodemailer from "nodemailer";
import { dictionaries, translator, type Lang } from "@/i18n";
import { SITE_URL } from "@/lib/site";

/** Any mailbox that allows sending over SMTP. Gmail needs an app password, not the account's own one. */
const settings = () => ({ host: process.env.SMTP_HOST || "smtp.gmail.com", port: Number(process.env.SMTP_PORT) || 465, user: process.env.SMTP_USER, pass: process.env.SMTP_PASSWORD });
export const mailReady = () => { const s = settings(); return !!(s.user && s.pass); };

export function resetMail(lang: Lang, to: string, token: string) {
  const t = translator(dictionaries[lang]);
  // The address comes from our own settings, never from the request, so nobody can have a link to another site sent out.
  // The person's name is left out: anybody can sign up with somebody else's address and a name that is really an advert.
  const text = t("mail.resetBody", { link: `${SITE_URL}/reset/${token}` });
  return { to: { name: "", address: to }, subject: t("mail.resetSubject"), text };
}
export async function sendMail(mail: ReturnType<typeof resetMail>) {
  const { host, port, user, pass } = settings();
  const transport = nodemailer.createTransport({ host, port, secure: port === 465, requireTLS: port !== 465, auth: { user, pass }, connectionTimeout: 8000, greetingTimeout: 8000, socketTimeout: 10_000 });
  try { await transport.sendMail({ ...mail, from: { name: "Muslims of Karachi", address: user! } }); } finally { transport.close(); }
}
