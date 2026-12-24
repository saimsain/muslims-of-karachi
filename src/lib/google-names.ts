import { changesSchema } from "./mosque-fields";

/** The parts of a Google Maps place this site looks at. Phone numbers, reviews and photos are never asked for. */
export type GooglePlace = {
  placeId: string; title?: string | null; localName?: string | null; latitude?: number | null; longitude?: number | null;
  placeTypes?: string[] | null; categories?: string[] | null; primaryType?: string | null; formattedAddress?: string | null; description?: string | null; businessStatus?: string | null;
};
export const GOOGLE_FIELDS = "placeId,title,localName,latitude,longitude,placeTypes,categories,primaryType,formattedAddress,description,businessStatus";

const ARABIC = /[\u0600-\u06ff]/, LATIN = /[a-z]/i;
const MOSQUE_WORD = /mas+ji[dt]|masjad|majid\b|mosque|musal+a|مسجد|مصلی/i;
// Listing these publicly could put worshippers at risk. See docs/DATA.md.
const PROTECTED = /ahm[ae]d+[iy]|q[ae]d[iy]*r?[iy]*ya?n|qadr?ian|mirza ?i|احمدی|قادیان|مرزائی/i;
/** Arabic keyboards write some Urdu letters differently. */
const urdu = (s: string) => s.normalize("NFC").replace(/[يى]/g, "ی").replace(/ك/g, "ک").replace(/ه/g, "ہ");
const plainText = (s: string) => urdu(s).replace(/[\u064b-\u065f\u0670\u0640\u200b-\u200f]/g, "").replace(/ھ/g, "ہ");
/** Words that show the entry is something beside a mosque, a building site, or a note on the map. */
const NOT_A_NAME = /\bnear\b|\bopp(osite|\.)?\b|\bbehind\b|\bshop\b|\broad?$|\bstreet\b|\bgate\b|\bpark(ing)?\b(?!.*masjid)|biryani|burger|store|market|house\b|flat\b|apartment|qab[ae]?r\b|آرام گاہ|دربار|station|hospital$|hotel|bakery|tailor|\bplot\b|\bstop\b|\bchowk\b|jewel|maktab|\bschool\b|\boffice\b|\bclinic\b|committee|trust\b|madrsa|مدرسہ|madar?as\w*|madrass\w*|darul? ?ifta|\bground\b|\bchildren\b|website|online|\bsite\b|location|under constru|wu?a?[zd]u?o? khana|jam\w* ?khana|shrine|mazar|dargah|darbar|مزار|درگاہ|qabrist|graveyard|academy|mehfil/i;
/** Only words that every mosque's name has. */
const PLAIN = /^((jam[aeiy]+h?|jame|central|the|new|small|markazi|prayer|area|masjid|mosque|musal+ah?|in|e|جامع|جامعہ|مسجد|مرکزی|المسجد|مصلی|نماز)[^\p{L}]*)+$/iu;
// The site shows no school of thought or party. These are the ways people spell them on Google.
const LABEL = /[([]?\s*(\b((maslak\s+)?a?e?h?l[aeiuy]*h?\s*[-ei]*\s*(ul\s+)?h?ad+[iea]+(s+|th|ts|z|t)h?|(maslak\s+)?[ae]hl\s*[- ]*(e|us|ul)?[- ]*sun+[ai]t?h?(\s*wal? ?jama\w*)?|deo?\s?band\w*|due band|b[aei]*r[aei]*l+[aeiy]*[vw]+[iey]+|hanfi|hanafi|sunni|shi'?y?a|shi'?ite?|wahh?abi|salafi|ismaili|(dawoodi\s+)?bohra(\s+community)?|jui-?f?)\b|(?<!\p{L})(مسلک )?(ا[ہھ]ل[ِ ]*حدیث|ا[ہھ]لی?[ِ ]*سنت|دیو ?بندی?|بریلوی|سنی|شیعہ|وہابی|حنفی)( و? ?الجماعت)?( مسلک)?(?!\p{L}))\s*[)\]]?/giu;
const TIME = /((jum+a[ht]?|zuhr|namaz|time|جمعہ)[\s/:]*)*(?<!\d)\d{1,2}([:.]\d\d\s*([ap]m)?|\s*[ap]m)\b/gi;

const tidy = (s: string) => {
  s = s.replace(/^\s*\(([^()]*)\)\s*$/, "$1").replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069\ue000-\uf8ff\ufe0f]|\p{Extended_Pictographic}/gu, "").replace(/\(\s*\)|\[\s*\]/g, " ").replace(/\s+,/g, ",").replace(/^[\s۔،,.\-–|:)\/*]+|[\s۔،,.\-–|:(&\/*]+$/g, "");
  if (s.split("(").length !== s.split(")").length) s = s.replace(/[()]/g, " ");
  return s.replace(/\s+/g, " ").trim();
};
/** Splits "Qadri Masjid قادری مسجد" into its two scripts. A side with nothing but "mosque" in it is dropped. */
export function splitName(title: string): { nameEn: string | null; nameUr: string | null } {
  const whole = urdu(title).replace(/^[2-9CFGHJMPQRVWX]{4}\+[2-9CFGHJMPQRVWX]{2,3}[ ,]*/, "").replace(/[\u2010-\u2015]/g, "-");
  let raw = whole.replace(LABEL, " ");
  // "Masjid Bilal e (label)" leaves an "e" behind. "Block E" is an address.
  if (raw !== whole) raw = raw.replace(/(?<!\b(?:block|sector|phase|street))[\s-]+e\s*$/i, "");
  raw = raw.replace(TIME, " ");
  let en = LATIN.test(raw) ? tidy(raw.replace(/[\u0600-\u06ff\u200c]+/g, " ")) : "", ur = tidy(LATIN.test(raw) ? (raw.match(/[\u0600-\u06ff\u200c\s]+([\d\/-]+(?=\s*([\u0600-\u06ff]|$)))?/g) ?? []).join(" ") : raw);
  if (PLAIN.test(en) || !LATIN.test(en)) en = "";
  if (PLAIN.test(ur) || !ARABIC.test(ur)) ur = "";
  // Karachi mappers often leave out the word itself ("Madina", "Aqsa").
  if (en && !MOSQUE_WORD.test(en)) en = `${en} Masjid`;
  if (ur && !/مسجد|مصلی/.test(ur)) ur = `مسجد ${ur}`;
  if (en.length > 4 && en === en.toUpperCase()) en = en.toLowerCase().replace(/(?<![a-z'’])[a-z]/g, (c) => c.toUpperCase());
  en = en.replace(/^[a-z]/, (c) => c.toUpperCase());
  return { nameEn: en || null, nameUr: ur || null };
}

/** The listing to offer a moderator, or null when this is not clearly a mosque with a name of its own. */
export function mosqueFrom(p: GooglePlace) {
  const title = p.title ?? "";
  if ([title, p.localName, p.formattedAddress, p.description].some((s) => s && PROTECTED.test(plainText(s)))) return null;
  const kinds = [...(p.placeTypes ?? []), ...(p.categories ?? []), p.primaryType ?? ""].join(" ");
  if (!/mosque/i.test(kinds) || !MOSQUE_WORD.test(`${title} ${p.localName ?? ""}`) || NOT_A_NAME.test(title) || title.length > 70) return null;
  const name = splitName(title);
  const ok = changesSchema.safeParse({ ...name, latitude: p.latitude, longitude: p.longitude });
  return ok.success && (name.nameEn || name.nameUr) ? { ...name, latitude: p.latitude!, longitude: p.longitude! } : null;
}

const SAME: [RegExp, string][] = [[/mohamm?[ae]d|muhamm?[ae]d|mahamm\w*d/g, "mhmd"], [/usma?a?n\w*|osman\w*/g, "smn"], [/makk\w*|mecca/g, "mk"], [/madin\w*|madni/g, "mdn"]];
const COMMON = /^(jam[aeiy]*\w?|jamm?a|masj\w*|masi?j\w*|mosque|e|o|ul|al|us|ur|un|ud|as|an|and|wa|hazrat|the|karachi|faizan|مسجد|جامع|جامعہ)$/;
/** What is left of a name once common words and the many ways of spelling it are ironed out. */
const words = (s: string | null) => {
  let t = (s ?? "").toLowerCase().normalize("NFKD");
  for (const [a, b] of SAME) t = t.replace(a, b);
  return t.replace(/[^a-z0-9\u0600-\u06ff]+/g, " ").split(" ").filter((w) => w && !COMMON.test(w))
    .map((w) => (/[a-z]/.test(w) ? w.replace(/ph/g, "f").replace(/[aeiouyhw]/g, "").replace(/[qc]/g, "k").replace(/z/g, "s").replace(/(.)\1+/g, "$1") || w : w));
};
type Named = { nameEn: string | null; nameUr: string | null };
/** 0 for nothing in common, 1 when every word of the shorter name is in the other. */
export const alike = (a: Named, b: Named) => {
  const A = [...new Set([...words(a.nameEn), ...words(a.nameUr)])], B = [...new Set([...words(b.nameEn), ...words(b.nameUr)])];
  return A.length && B.length ? A.filter((w) => B.includes(w)).length / Math.min(A.length, B.length) : 0;
};
