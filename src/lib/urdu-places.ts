/** Place names in Urdu. Draft spellings: a fluent reader should check them (see README). */
const WHOLE: Record<string, string> = {
  Baldia: "بلدیہ", "Bin Qasim": "بن قاسم", Gadap: "گڈاپ", Gulberg: "گلبرگ", "Gulshan-e-Iqbal": "گلشنِ اقبال", Jamshed: "جمشید", Keamari: "کیماڑی", Korangi: "کورنگی",
  Landhi: "لانڈھی", Liaquatabad: "لیاقت آباد", Lyari: "لیاری", Malir: "ملیر", Manghopir: "منگھوپیر", Mauripur: "ماڑی پور", Mominabad: "مومن آباد", "New Karachi": "نیو کراچی",
  "North Karachi": "نارتھ کراچی", "North Nazimabad": "نارتھ ناظم آباد", Nazimabad: "ناظم آباد", Orangi: "اورنگی", "Orangi Town": "اورنگی ٹاؤن", Saddar: "صدر", "Shah Faisal": "شاہ فیصل", SITE: "سائٹ",
  "Gulistan-e-Johar": "گلستانِ جوہر", "Gulistan-e-Jauhar": "گلستانِ جوہر", Clifton: "کلفٹن", "Old Clifton": "پرانا کلفٹن", DHA: "ڈی ایچ اے", PECHS: "پی ای سی ایچ ایس", SMCHS: "سندھی مسلم سوسائٹی", "FB Area": "ایف بی ایریا",
  "Bahria Town": "بحریہ ٹاؤن", Bahadurabad: "بہادر آباد", "Surjani Town": "سرجانی ٹاؤن", "Buffer Zone": "بفر زون", Mahmudabad: "محمود آباد", "Azam Basti": "اعظم بستی", "Model Colony": "ماڈل کالونی",
  "Moosa Colony": "موسیٰ کالونی", "Ittehad Town": "اتحاد ٹاؤن", "Gulshan-e-Hadeed": "گلشنِ حدید", "Gulshan-e-Maymar": "گلشنِ معمار", Kharadar: "کھارادر", "Aram Bagh": "آرام باغ", Azizabad: "عزیز آباد", "PIB Colony": "پی آئی بی کالونی",
  "Civil Lines": "سول لائنز", Gizri: "گزری", "Sher Shah": "شیر شاہ", Metroville: "میٹروول", Saudabad: "سعود آباد", "Shah Latif Town": "شاہ لطیف ٹاؤن", "Korangi Industrial Area": "کورنگی صنعتی علاقہ",
  "Tariq Road": "طارق روڈ", "University Road": "یونیورسٹی روڈ", "Shahrah-e-Pakistan": "شاہراہِ پاکستان", "Shahrah-e-Faisal": "شاہراہِ فیصل", "I.I. Chundrigar Road": "آئی آئی چندریگر روڈ", "M.A. Jinnah Road": "ایم اے جناح روڈ", "Burns Road": "برنس روڈ", "Rashid Minhas Road": "راشد منہاس روڈ", "Gol Masjid": "گول مسجد", "Nagan Chowrangi": "ناگن چورنگی", "Boat Basin": "بوٹ بیسن", "Water Pump": "واٹر پمپ",
};
const PART: Record<string, string> = { Block: "بلاک", Sector: "سیکٹر", Phase: "فیز" };
/** The Urdu for a place, with "Block 5" and the like translated, or null when we do not have it. */
export function urduPlace(name: string): string | null {
  const whole = WHOLE[name];
  if (whole) return whole;
  const m = /^(.+?) (Block|Sector|Phase) (.+)$/.exec(name), base = m && WHOLE[m[1]!];
  return base ? `${base} ${PART[m[2]!]} ${m[3]}` : null;
}
/** Neighbourhood and town in the reader's language, without saying the same name twice. */
export const placeText = (lang: "en" | "ur", ...names: (string | null | undefined | false)[]) =>
  [...new Set(names.filter((n): n is string => !!n))].map((n) => (lang === "ur" ? urduPlace(n) ?? n : n)).join(lang === "ur" ? "، " : ", ");
