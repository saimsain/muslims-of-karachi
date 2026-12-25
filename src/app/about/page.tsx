import type { Metadata } from "next";
import Link from "next/link";
import { Narrow } from "@/components/narrow";
import { getT } from "@/i18n/server";
export async function generateMetadata(): Promise<Metadata> { return { title: (await getT()).t("nav.about") }; }

const EN: [string, string, string[]][] = [
  ["who", "Who keeps it", ["The mosques themselves, and the people who pray in them. Listings started from OpenStreetMap, a map anyone can edit, and from Google Maps, so a name or pin may be wrong. The ones from Google Maps say “not yet checked” until the mosque's caretaker takes them on. If you see a mistake, use “Correct something” on the mosque's page. You need an account for that, so we know who sent it.",
    "When a mosque's own caretaker takes on its page, it is marked “Run by its caretaker”. A moderator checks each claim, or another verified mosque vouches for them with an invite."]],
  ["times", "About the times", ["Jamaat times are what each mosque or its visitors tell us. Where nobody has, we say so and leave the clock empty.",
    "The times each prayer begins are worked out from the sun for Karachi, using the University of Karachi method. They are not jamaat times."]],
  ["sect", "Every mosque is listed the same way", ["The directory does not record or show any school of thought."]],
  ["privacy", "Privacy", ["You can search without an account. If you use “Near me”, your location stays on your phone and is not sent to us. Map pictures come from OpenFreeMap, which sees which part of the map you look at.",
    "To stop abuse we keep a scrambled code made from your internet address when you make an account, sign in, ask for a new password, report a mistake, confirm times or have a photo read. We do not store the address itself.",
    "If you make an account we keep your name, your mobile number or email, and a record of the corrections and mosques you send. Only moderators can see your name, your contact and who sent what; the site never shows them. A correction itself appears once it is approved, and the mosque's caretaker may see it with your note, but not your name. There are no adverts and no tracking.", "If you let us read the times from a photo, a smaller copy without its location goes to Google's AI, which may keep it and use it to improve its products. We do not store the photo."]],
];
const UR: [string, string, string[]][] = [
  ["who", "اسے کون سنبھالتا ہے", ["خود مساجد اور ان میں نماز پڑھنے والے لوگ۔ معلومات OpenStreetMap سے لی گئی ہیں، جسے کوئی بھی بدل سکتا ہے، اور Google Maps سے، اس لیے نام یا جگہ غلط ہو سکتی ہے۔ Google Maps والی مساجد پر ”ابھی جانچی نہیں گئی“ لکھا رہتا ہے جب تک مسجد کے منتظم صفحہ نہ سنبھال لیں۔ غلطی نظر آئے تو مسجد کے صفحے پر ”درستی کریں“ استعمال کریں۔ اس کے لیے اکاؤنٹ چاہیے، تاکہ معلوم ہو کہ درستی کس نے بھیجی۔",
    "جب مسجد کے اپنے منتظم صفحہ سنبھال لیتے ہیں تو اس پر ”منتظم خود سنبھالتے ہیں“ لکھا آتا ہے۔ ہر درخواست نگران دیکھتے ہیں، یا کوئی تصدیق شدہ مسجد دعوت کے ذریعے ضمانت دیتی ہے۔"]],
  ["times", "اوقات کے بارے میں", ["جماعت کے اوقات وہی ہیں جو مسجد یا وہاں آنے والے بتاتے ہیں۔ جہاں کسی نے نہیں بتایا وہاں گھڑی خالی رہتی ہے۔",
    "نماز شروع ہونے کے اوقات کراچی کے لیے سورج کے حساب سے، جامعہ کراچی کے طریقے پر نکالے گئے ہیں۔ یہ جماعت کے اوقات نہیں۔"]],
  ["sect", "ہر مسجد ایک ہی طرح درج ہے", ["یہاں کسی مسلک کا اندراج یا ذکر نہیں کیا جاتا۔"]],
  ["privacy", "رازداری", ["تلاش کے لیے اکاؤنٹ نہیں چاہیے۔ ”میرے قریب“ استعمال کرنے پر آپ کی جگہ آپ کے فون میں ہی رہتی ہے، ہمیں نہیں بھیجی جاتی۔ نقشے کی تصویریں OpenFreeMap سے آتی ہیں، جو دیکھ سکتا ہے کہ آپ نقشے کا کون سا حصہ دیکھ رہے ہیں۔",
    "غلط استعمال روکنے کے لیے ہم اکاؤنٹ بنانے، سائن اِن، نیا پاس ورڈ مانگنے، شکایت، تصدیق یا تصویر پڑھوانے کے وقت آپ کے انٹرنیٹ پتے سے بنا ایک خفیہ کوڈ رکھتے ہیں، خود پتہ نہیں رکھتے۔",
    "اگر آپ اکاؤنٹ بنائیں تو ہم آپ کا نام، موبائل نمبر یا ای میل، اور آپ کی بھیجی ہوئی درستیوں اور مساجد کا ریکارڈ رکھتے ہیں۔ آپ کا نام، رابطہ اور یہ کہ کس نے کیا بھیجا، صرف نگران دیکھ سکتے ہیں؛ سائٹ پر یہ کبھی نہیں دکھائے جاتے۔ درستی منظور ہونے پر سائٹ پر آ جاتی ہے، اور مسجد کے منتظم اسے آپ کے نوٹ کے ساتھ دیکھ سکتے ہیں، مگر آپ کا نام نہیں۔ یہاں نہ اشتہار ہیں نہ ٹریکنگ۔", "اگر آپ تصویر سے اوقات بھریں تو اس کی چھوٹی نقل، جگہ کی معلومات کے بغیر، Google کے AI کو جاتی ہے، جو اسے رکھ سکتا ہے اور اپنی مصنوعات بہتر بنانے میں استعمال کر سکتا ہے۔ ہم تصویر محفوظ نہیں کرتے۔"]],
];
export default async function About() {
  const { t, lang } = await getT();
  return <Narrow title={t("nav.about")} intro={t("site.description")}>{(lang === "ur" ? UR : EN).map(([id, h, ps]) => <section key={id} id={id} className="mb-8 max-w-[65ch]"><h2 className="text-xl">{h}</h2>{ps.map((p) => <p key={p} className="mt-2">{p}</p>)}</section>)}
    <p className="text-soft"><a className="link" href="https://www.openstreetmap.org/copyright">{t("footer.data")}</a> (ODbL). {t("footer.google")}. <Link className="link" href="/add">{t("nav.add")}</Link></p></Narrow>;
}
