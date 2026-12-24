import type { Metadata } from "next";
import Link from "next/link";
import { Narrow } from "@/components/narrow";
import { getT } from "@/i18n/server";
export async function generateMetadata(): Promise<Metadata> { return { title: (await getT()).t("nav.about") }; }

const EN: [string, string, string[]][] = [
  ["who", "Who keeps it", ["The mosques themselves, and the people who pray in them. Listings started from OpenStreetMap, a map anyone can edit, and from Google Maps, so a name or pin may be wrong. The ones from Google Maps say “not yet checked” until the mosque's caretaker takes them on. If you see a mistake, use “Correct something” on the mosque's page. No account is needed.",
    "When a mosque's own caretaker takes on its page, it is marked “Run by its caretaker”. A moderator checks each claim, or another verified mosque vouches for them with an invite."]],
  ["times", "About the times", ["Jamaat times are what each mosque or its visitors tell us. Where nobody has, we say so and leave the clock empty.",
    "The times each prayer begins are worked out from the sun for Karachi, using the University of Karachi method. They are not jamaat times."]],
  ["sect", "Every mosque is listed the same way", ["The directory does not record or show any school of thought."]],
  ["privacy", "Privacy", ["You can search without an account. If you use “Near me”, your location stays on your phone and is not sent to us. Map pictures come from OpenFreeMap, which sees which part of the map you look at.",
    "To stop abuse we keep a scrambled code made from your internet address when you send a correction, report or confirmation. We do not store the address itself.",
    "If you look after a mosque we keep your name and your mobile number or email. Moderators can see them. They are never shown on the site. There are no adverts and no tracking."]],
];
const UR: [string, string, string[]][] = [
  ["who", "اسے کون سنبھالتا ہے", ["خود مساجد اور ان میں نماز پڑھنے والے لوگ۔ معلومات OpenStreetMap سے لی گئی ہیں، جسے کوئی بھی بدل سکتا ہے، اور Google Maps سے، اس لیے نام یا جگہ غلط ہو سکتی ہے۔ Google Maps والی مساجد پر ”ابھی جانچی نہیں گئی“ لکھا رہتا ہے جب تک مسجد کے منتظم صفحہ نہ سنبھال لیں۔ غلطی نظر آئے تو مسجد کے صفحے پر ”درستی کریں“ استعمال کریں۔ اکاؤنٹ کی ضرورت نہیں۔",
    "جب مسجد کے اپنے منتظم صفحہ سنبھال لیتے ہیں تو اس پر ”منتظم خود سنبھالتے ہیں“ لکھا آتا ہے۔ ہر درخواست نگران دیکھتے ہیں، یا کوئی تصدیق شدہ مسجد دعوت کے ذریعے ضمانت دیتی ہے۔"]],
  ["times", "اوقات کے بارے میں", ["جماعت کے اوقات وہی ہیں جو مسجد یا وہاں آنے والے بتاتے ہیں۔ جہاں کسی نے نہیں بتایا وہاں گھڑی خالی رہتی ہے۔",
    "نماز شروع ہونے کے اوقات کراچی کے لیے سورج کے حساب سے، جامعہ کراچی کے طریقے پر نکالے گئے ہیں۔ یہ جماعت کے اوقات نہیں۔"]],
  ["sect", "ہر مسجد ایک ہی طرح درج ہے", ["یہاں کسی مسلک کا اندراج یا ذکر نہیں کیا جاتا۔"]],
  ["privacy", "رازداری", ["تلاش کے لیے اکاؤنٹ نہیں چاہیے۔ ”میرے قریب“ استعمال کرنے پر آپ کی جگہ آپ کے فون میں ہی رہتی ہے، ہمیں نہیں بھیجی جاتی۔ نقشے کی تصویریں OpenFreeMap سے آتی ہیں، جو دیکھ سکتا ہے کہ آپ نقشے کا کون سا حصہ دیکھ رہے ہیں۔",
    "غلط استعمال روکنے کے لیے ہم درستی، شکایت یا تصدیق کے وقت آپ کے انٹرنیٹ پتے سے بنا ایک خفیہ کوڈ رکھتے ہیں، خود پتہ نہیں رکھتے۔",
    "اگر آپ مسجد کے منتظم ہیں تو ہم آپ کا نام اور موبائل نمبر یا ای میل رکھتے ہیں۔ یہ نگران دیکھ سکتے ہیں، سائٹ پر کبھی نہیں دکھائے جاتے۔ یہاں نہ اشتہار ہیں نہ ٹریکنگ۔"]],
];
export default async function About() {
  const { t, lang } = await getT();
  return <Narrow title={t("nav.about")} intro={t("site.description")}>{(lang === "ur" ? UR : EN).map(([id, h, ps]) => <section key={id} id={id} className="mb-8"><h2 className="text-xl">{h}</h2>{ps.map((p) => <p key={p} className="mt-2">{p}</p>)}</section>)}
    <p className="text-soft"><a className="link" href="https://www.openstreetmap.org/copyright">{t("footer.data")}</a> (ODbL). {t("footer.google")}. <Link className="link" href="/add">{t("nav.add")}</Link></p></Narrow>;
}
