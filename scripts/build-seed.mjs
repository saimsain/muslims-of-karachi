// Turns the raw OpenStreetMap download into data/seed/mosques.json.
// Rules are described in docs/DATA.md.
import { mkdir, readFile, writeFile } from "node:fs/promises";

const read = async (n) => JSON.parse(await readFile(`data/raw/${n}.json`, "utf8"));
const [mosquesRaw, placesRaw, boundariesRaw] = await Promise.all(["mosques", "places", "boundaries"].map(read));

const ARABIC = /[\u0600-\u06ff]/;
const LATIN = /[a-z]/i;
const has = (re, ...s) => s.some((x) => x && re.test(x));

// ---------- geography ----------
const rad = (d) => (d * Math.PI) / 180;
const metres = (a, b) => {
  const x = rad(b.lng - a.lng) * Math.cos(rad((a.lat + b.lat) / 2));
  return Math.hypot(x, rad(b.lat - a.lat)) * 6371000;
};
/** Even-odd test over every segment of a relation's outer and inner ways. */
const inside = (rel, p) => {
  let odd = false;
  for (const m of rel.members ?? []) {
    if (m.type !== "way" || !m.geometry) continue;
    for (let i = 1; i < m.geometry.length; i++) {
      const a = m.geometry[i - 1], b = m.geometry[i];
      if (a.lat > p.lat !== b.lat > p.lat && p.lng < ((b.lon - a.lon) * (p.lat - a.lat)) / (b.lat - a.lat) + a.lon) odd = !odd;
    }
  }
  return odd;
};
const rels = boundariesRaw.elements.filter((r) => r.type === "relation");
const relName = (r) => r.tags["name:en"] ?? r.tags.name ?? "";
const karachi = rels.find((r) => r.tags.admin_level === "5" && /Karachi/.test(relName(r)));
const towns = rels.filter((r) => r.tags.admin_level === "7" && /Town$/.test(relName(r)));
if (!karachi || towns.length < 15) throw new Error("Administrative boundaries are missing from the download");

const places = placesRaw.elements
  .map((n) => ({ lat: n.lat, lng: n.lon, name: n.tags["name:en"] ?? n.tags.name, kind: n.tags.place }))
  .filter((n) => n.name && LATIN.test(n.name) && !/^(UC|Sector|Block|C1|F|D) ?-?/.test(n.name));
const areaOf = (p) => {
  let best, dist = 2500;
  for (const q of places) {
    if (Math.abs(q.lat - p.lat) > 0.03) continue;
    const d = metres(p, q);
    if (d < dist) [best, dist] = [q, d];
  }
  return best?.name ?? null;
};
const tidyArea = (s) =>
  s?.replace(/\bCooperative Housing Society\b/i, "Society").replace(/\s+e\s+/g, "-e-").replace(/\s+/g, " ").trim() ?? null;

// ---------- names ----------
const clean = (s) =>
  (s ?? "").replace(/[\ue000-\uf8ff]/g, "").replace(/^\s*\d+ photos?\s*/i, "").replace(/[۔.]+\s*$/, "").replace(/\s+/g, " ").trim();
const IS_MOSQUE_WORD = /mas+ji[dt]|masjad|majid\b|mosque|musal+a|مسجد|مصلی/i;
const GENERIC = /^((jam[ai]a?|jamia|central|the)?\s*(masjid|mosque)|(جامع )?مسجد|masjid e|muslim|jamia)$/i;

/** Splits "Qadri Masjid قادری مسجد" into its two scripts. */
const names = (t) => {
  const raw = clean(t.name);
  let en = clean(t["name:en"]), ur = clean(t["name:ur"]);
  const mixed = ARABIC.test(raw) && LATIN.test(raw);
  if (mixed) {
    en ||= clean(raw.replace(/[\u0600-\u06ff\u200c۔،]+/g, " ").replace(/[()|-]\s*[()|-]?\s*$/g, "").replace(/\(\s*\)?/g, ""));
    ur ||= clean((raw.match(/[\u0600-\u06ff\u200c\s]+/g) ?? []).join(" "));
  } else if (ARABIC.test(raw)) ur ||= raw;
  else en ||= raw;
  if (!LATIN.test(en)) en = "";
  if (!ARABIC.test(ur)) ur = "";
  if (en && en === en.toUpperCase() && en.length > 4) en = en.toLowerCase().replace(/\b[a-z]/g, (c) => c.toUpperCase());
  // Karachi mappers often leave out the word itself ("Madina", "Aqsa").
  if (en && !IS_MOSQUE_WORD.test(en)) en = `${en.replace(/^(jam[ai]a?)\s+/i, "Jama ")} Masjid`;
  if (ur && !/مسجد|مصلی/.test(ur)) ur = `مسجد ${ur}`;
  return { en, ur };
};

// ---------- what is left out, and why ----------
const reasons = {
  outside: 0, unnamed: 0, notMosque: 0, protected: 0, duplicate: 0,
};
// Listing these publicly could put worshippers at risk. See docs/DATA.md.
const PROTECTED = /ahmad[iy]+a|qadian|mirzai|احمدی|قادیان/i;
const NOT_MOSQUE =
  /jam\w* ?khana|shrine|mazar|dargah|darbar|مزار|درگاہ|qabrist|graveyard|naat academy|online quran|\bstore\b|pvt|\bschool\b(?!.*(mas|mosq))|\bground\b|academy|^civil hospital$|mehfil/i;
const NOT_MOSQUE_ALONE = /imam ?bar\w*|imam ?bargh?\w*|bargah|امام ?بار|madras\w*|madars\w*|madrass\w*|مدرسہ|eid ?gah|عید ?گاہ|islamic cent|tul binat/i;

const slugify = (s) => s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60);
const out = [];
for (const el of mosquesRaw.elements) {
  const t = el.tags;
  const p = { lat: el.lat ?? el.center?.lat, lng: el.lon ?? el.center?.lon };
  if (!p.lat || !inside(karachi, p)) { reasons.outside++; continue; }
  const all = [t.name, t["name:en"], t["name:ur"]];
  if (has(PROTECTED, ...all, t.denomination)) { reasons.protected++; continue; }
  if (/ismai?li/i.test(t.denomination ?? "")) { reasons.notMosque++; continue; }
  if ((has(NOT_MOSQUE, ...all) || has(NOT_MOSQUE_ALONE, ...all)) && !has(IS_MOSQUE_WORD, ...all)) { reasons.notMosque++; continue; }
  if (t.religion && t.religion !== "muslim") { reasons.notMosque++; continue; }
  const { en, ur } = names(t);
  if (!en && !ur) { reasons.unnamed++; continue; }
  const area = tidyArea(areaOf(p));
  const town = towns.find((r) => inside(r, p));
  out.push({
    osm: `${el.type}/${el.id}`,
    nameEn: en || null,
    nameUr: ur || null,
    lat: +p.lat.toFixed(6),
    lng: +p.lng.toFixed(6),
    area,
    town: town ? relName(town).replace(/ Town$/, "") : null,
    // OpenStreetMap streets here are often pasted map addresses; keep only plain ones.
    street:
      t["addr:street"] && t["addr:street"].length <= 45 && !/[,+]|karachi|pakistan/i.test(t["addr:street"]) && LATIN.test(t["addr:street"])
        ? clean(t["addr:street"]) : null,
    wheelchair: t.wheelchair === "yes" ? true : null,
    generic: GENERIC.test(en || ur),
  });
}

// Same place mapped twice (a point and a building): same-ish name within 60 m, or a nameless twin within 25 m.
const key = (m) =>
  (m.nameEn ?? m.nameUr).toLowerCase().replace(/\b(jam[ai]a?|jamia|masjid|mosque|[eo]|ul|al)\b|مسجد|جامع/g, "").replace(/[aeiou\W_]/gu, "");
const kept = [];
for (const m of out.sort((a, b) => Number(a.generic) - Number(b.generic) || a.osm.localeCompare(b.osm))) {
  const twin = kept.find((k) => Math.abs(k.lat - m.lat) < 0.001 && (metres(k, m) < 25 || (metres(k, m) < 60 && (m.generic || key(k) === key(m)))));
  if (twin) {
    twin.nameUr ??= m.nameUr; twin.street ??= m.street; twin.wheelchair ??= m.wheelchair;
    reasons.duplicate++;
  } else kept.push(m);
}

const used = new Set();
const seed = kept.sort((a, b) => a.osm.localeCompare(b.osm)).map((m) => {
  const base = slugify([m.nameEn ?? "masjid", m.area].filter(Boolean).join(" ")) || "masjid";
  const slug = used.has(base) ? `${base}-${m.osm.split("/")[1].slice(-5)}` : base;
  if (used.has(slug)) throw new Error(`Duplicate slug ${slug}`);
  used.add(slug);
  const rest = { ...m };
  delete rest.generic;
  return { slug, ...rest };
});

await mkdir("data/seed", { recursive: true });
await writeFile(
  "data/seed/mosques.json",
  `{"source":"OpenStreetMap contributors, ODbL 1.0","extracted":"${mosquesRaw.osm3s.timestamp_osm_base.slice(0, 10)}","mosques":[\n${seed.map((m) => JSON.stringify(m)).join(",\n")}\n]}\n`,
);
const count = (f) => seed.filter(f).length;
console.log({ read: mosquesRaw.elements.length, leftOut: reasons, kept: seed.length, withUrdu: count((m) => m.nameUr), urduOnly: count((m) => !m.nameEn), withArea: count((m) => m.area), withTown: count((m) => m.town), withStreet: count((m) => m.street) });
