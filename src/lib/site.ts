export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000").replace(/\/$/, "");
export const WHATSAPP = (process.env.NEXT_PUBLIC_WHATSAPP_NUMBER ?? "").replace(/\D/g, "");
/** Whether the site can send email. Set in next.config.ts from the mail settings. */
export const MAIL = process.env.NEXT_PUBLIC_MAIL === "1";
export const waLink = (text: string, to = "") => `https://wa.me/${to}?text=${encodeURIComponent(text)}`;
