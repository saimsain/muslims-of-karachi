import { z } from "zod";
import { type JamaatTimes, PRAYERS, SLOTS, type TimesPatch } from "./times";

/** Trims, drops control and direction-override characters, and turns "" into null. */
export const cleanText = (s: string) =>
  s.replace(/[\u0000-\u0009\u000b-\u001f\u007f\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, "").replace(/[ \t]+/g, " ").trim();
const text = (max: number) => z.string().max(max * 2).transform(cleanText).pipe(z.string().max(max)).transform((s) => s || null).nullable();

const clock = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
export const timesSchema: z.ZodType<TimesPatch> = z.strictObject({
  ...Object.fromEntries(PRAYERS.filter((p) => p !== "maghrib").map((p) => [p, clock.nullish()])) as Record<"fajr" | "dhuhr" | "asr" | "isha", z.ZodOptional<z.ZodNullable<typeof clock>>>,
  maghrib: z.union([clock, z.string().regex(/^\+\d{1,2}$/)]).nullish(),
  jumuah: z.array(z.strictObject({ talk: clock.optional(), jamaat: clock })).max(4).transform((a) => (a.length ? a : null)).nullish(),
});

const website = z.string().trim().max(300).transform((s, ctx) => {
  if (!s) return null;
  try {
    const u = new URL(/^https?:\/\//i.test(s) ? s : `https://${s}`);
    if (u.protocol === "http:") u.protocol = "https:";
    if (u.protocol !== "https:" || !u.hostname.includes(".") || u.username || u.password) throw new Error();
    return u.toString();
  } catch {
    ctx.addIssue({ code: "custom", message: "website" });
    return z.NEVER;
  }
}).nullable();

/** Pakistani numbers in any common form, stored as +92XXXXXXXXXX. */
export function normalizePhone(raw: string): string | null {
  let d = raw.replace(/[^\d+]/g, "");
  d = d.replace(/^\+/, "").replace(/^00/, "");
  if (d.startsWith("0")) d = `92${d.slice(1)}`;
  else if (/^3\d{9}$/.test(d)) d = `92${d}`;
  return /^92\d{9,10}$/.test(d) ? `+${d}` : null;
}
const phone = z.string().max(30).transform((s, ctx) => {
  if (!s.trim()) return null;
  const p = normalizePhone(s);
  if (!p) { ctx.addIssue({ code: "custom", message: "phone" }); return z.NEVER; }
  return p;
}).nullable();

// School-of-thought labels are left out of the directory on purpose. See docs/DECISIONS.md.
const SECT = /\b(sunni|shia|shi'?ite?|deobandi?|bar[ei]lvi|bar[ei]lwi|ahl[ei]?[- ]?[ei]?[- ]?had(ee|i)[st]h?|wahh?abi|salafi|ahmad[iy]+a?|qadian\w*|ismaili|bohra)\b|(?<!\p{L})((سنی|شیعہ|دیوبند|دیوبندی|بریلوی|اہل ?حدیث|وہابی|احمدی)(وں)?|قادیان\p{L}*|احمدیہ)(?!\p{L})/iu;
export const mentionsSect = (s: string | null | undefined) => !!s && SECT.test(s);
const freeText = (max: number) => text(max).refine((s) => !mentionsSect(s), { message: "sect" });

const tri = z.union([z.boolean(), z.null()]);

/** Everything a caretaker can change directly. */
export const detailFields = {
  address: freeText(200),
  phone,
  website,
  holdsJumuah: tri,
  womensSpace: tri,
  womensNote: freeText(160),
  parking: tri,
  wheelchair: tri,
  jumuahLanguage: freeText(60),
  notes: freeText(600),
  times: timesSchema,
};
/** These say which mosque it is, so only a moderator can change them. */
export const identityFields = {
  nameEn: text(100),
  nameUr: text(100),
  latitude: z.number().min(24.6).max(25.7),
  longitude: z.number().min(66.6).max(67.7),
};
export const detailSchema = z.strictObject(detailFields).partial();
export const changesSchema = z.strictObject({ ...detailFields, ...identityFields }).partial();
export type MosqueChanges = z.infer<typeof changesSchema>;
export type FieldName = keyof MosqueChanges;
export const IDENTITY_KEYS = Object.keys(identityFields) as (keyof typeof identityFields)[];

/** The same text for the same value, whatever order its keys are in. */
export const same = (a: unknown, b: unknown): boolean => stable(a) === stable(b);
export const stable = (v: unknown): string =>
  v && typeof v === "object" && !Array.isArray(v)
    ? `{${Object.entries(v).filter(([, x]) => x !== undefined).sort(([a], [b]) => a.localeCompare(b)).map(([k, x]) => `${k}:${stable(x)}`).join()}}`
    : Array.isArray(v) ? `[${v.map(stable).join()}]` : JSON.stringify(v ?? null);

/** Only the fields that really differ from the listing, and within the times only the prayers that do. */
export function onlyChanged(current: Record<string, unknown>, next: MosqueChanges): MosqueChanges {
  const { times, ...rest } = next;
  const out = Object.fromEntries(Object.entries(rest).filter(([k, v]) => !same(current[k], v))) as MosqueChanges;
  const had = (current.times ?? {}) as Record<string, unknown>;
  const patch = Object.fromEntries(Object.entries(times ?? {}).filter(([slot, v]) => !same(had[slot], v)));
  return Object.keys(patch).length ? { ...out, times: patch } : out;
}
/** What somebody changed between two full sets of times, so that newer times they never saw stay as they are. */
export const timesPatch = (from: JamaatTimes, to: JamaatTimes): TimesPatch =>
  Object.fromEntries(SLOTS.filter((s) => !same(from[s], to[s])).map((s) => [s, to[s] ?? null]));
