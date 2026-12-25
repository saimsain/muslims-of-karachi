# Decisions

Choices made while building V1, and why. `docs/product-concept.md` is the original brief.

## Technical

| Choice | Why |
|---|---|
| Next.js 16 (App Router), TypeScript, Tailwind 4 | One codebase for site, server and PWA. Same stack as the sister project, Karachi Greeters. |
| Plain Postgres through Drizzle | Works on Supabase, a VPS or anywhere else. No lock-in to one provider's client library. |
| PGlite (Postgres compiled to WASM) when `DATABASE_URL` is unset | `npm run dev` and the tests need no installed database, and use the same SQL and migrations as production. |
| MapLibre GL + OpenFreeMap tiles | Free, no API key, no per-view billing, and clusters thousands of pins on a phone. Mapbox bills per load; Leaflet struggles at this pin count. |
| Prayer times calculated on the server/client with `adhan` (University of Karachi method) | No outside API to pay for or to fail. |
| Own small session auth: email or mobile number + password, scrypt, hashed tokens | Mosque staff often have a mobile number and no email they check. Hosted auth charges for SMS and needs an account. |

## Data

- Pre-seeded from OpenStreetMap (ODbL). Every seeded listing is **unclaimed** and says so. The licence requires the visible credit in the footer, map and data page.
- Google Maps listings were added on 24 December 2026 because OpenStreetMap has under a third of the mosques. They are labelled as not checked, and `google_id` marks them so they can be removed together. See `docs/DATA.md`.
- Google Maps is checked again every month by Apify calling this site directly. No n8n, no key on the site, and no extra service to keep running. New finds wait for a moderator.
- Phone numbers in OpenStreetMap are **not** imported: many are private mobiles nobody has confirmed.
- No sect or school-of-thought label is stored or shown.
- `area` is the neighbourhood the pin falls inside, or the nearest named one where there is no outline. `town` is the administrative town the pin falls inside.

- A few places belonging to people at risk are left out on purpose. A moderator can hide any listing for the same reason, and it stays hidden.

## Times

- The time a prayer **begins** is calculated and is always labelled so. It is never shown as a jamaat time. A mosque with no jamaat times shows empty clocks.
- Both Asr start times are shown.
- Maghrib is stored as "minutes after sunset", because that is how mosques run it. It moves by itself through the year.
- On Friday the next prayer is Jumuah where the mosque holds it.
- Each prayer's time keeps its own date. Times nobody has confirmed for 30 days carry a notice asking people to check, going by the oldest time shown.
- Two people correcting different prayers do not undo each other: only the prayers somebody changed are sent.
- A stored time that cannot be right for the season (a 6:30 Fajr in June) is treated as unknown when working out the next jamaat.
- A time that cannot belong to its prayer is refused when typed (for example Fajr at 6:30 pm).
- Ramadan depends on the moon, so a moderator turns its notice on and off by hand. Times set before the last switch, in either direction, carry a warning.

## Finding a place by the name people use

- A mosque's neighbourhood is worked out from its pin, against outlines from OpenStreetMap (`src/lib/localities.json`, made by `scripts/build-localities.mjs`). Before, it was the nearest named dot on the map, so nothing was ever "in PECHS". Each live deploy brings stored names in step; nobody types them, so no edit is lost, and page addresses stay as they are.
- The list also carries the other names for a spot: the wider place, a main road within 300 m, a few landmarks. Long forms, common spellings and Urdu place names are added in the browser.
- Roads and long forms count only when typed as a phrase ("jinnah road", "pakistan employees"), never word by word. Otherwise "ali masjid" finds everything beside M.A. Jinnah Road.
- When nothing is spelled as typed, words of four letters or more may have one letter wrong, and the page says it is showing close matches.

## Catching a jamaat

- Shows jamaats in the next 90 minutes that can still be reached. Travel is a rough guess from the straight distance: 80 m a minute on foot when near, otherwise 20 km/h and three minutes to park, and never less than ten. The page says it is a guess.
- Only times a mosque or a visitor gave are used, never calculated ones. With few times known, the page says how few and asks for more.
- On Fridays every Jumuah counts, so the second is offered when the first is out of reach. The talk is shown apart from the jamaat.
- A position more than five minutes old is looked up again before anything is said about leaving.
- The position never leaves the phone.

## Trust model

1. **Unclaimed**: from open data, or added by the public and approved. Anyone with an account can suggest times or corrections; a moderator approves them.
2. **Run by its caretaker**: a moderator approved the caretaker's claim, or another verified mosque invited them. One caretaker per mosque in V1.
3. **Invites** name one mosque, work once, last 30 days, and five can be open at a time. Opening the link does nothing until the person presses accept, so message previews cannot use it up. A mosque that already has a caretaker cannot be invited, and one that somebody has asked to claim waits for a moderator. Nobody can accept their own mosque's invite, and one mosque can bring in five others a week. A **new** mosque that arrives by invite stays off the site until a moderator has seen it.
4. Every step records who did it. Correcting or adding a mosque needs an account since 24 December 2026, by the owner's decision, and the moderators' page shows who sent and who approved each change. Reporting a mistake and confirming times still need none. Numbers and emails are not verified, so a name is what the person typed. **Revoking** removes the caretaker, signs them out, cancels their invites, can put the page back as it was, and lists every mosque they vouched for so a moderator can look at each.
5. **Corrections** on a mosque with a caretaker go to the caretaker (moderators can act too), otherwise to moderators. Name and pin changes always go to a moderator.
6. **"These times are right"**: one tap, once a day per person. It is cleared when the times change.

The weak point of invites is one bad caretaker vouching for others. Points 3 and 4 are there for that. If it is abused, the next step is to hold every invited mosque for a moderator.

## Limits on repeated tries

Counted per account where one is needed, otherwise per address and kept high, because Pakistani mobile networks put many phones behind one address. Signing in is limited per person and address together, so a stranger who knows a caretaker's number cannot lock them out. Making an account does reveal whether a number is already registered; that is accepted, because the alternative needs SMS.

A forgotten password: an account with an email gets a one-hour link by email. One with only a mobile number writes on WhatsApp and a moderator sends the link, because SMS costs money. Whoever meets a limit is sent to WhatsApp too.

## Times from a photo

A photo of the times board is read by Google's Gemini on its free tier, because boards are often clock faces or handwritten Urdu, which a plain text reader cannot manage. The key's project must have no billing attached, so it cannot cost anything. Three daily limits apply: 20 per person, 60 per address, 400 for the site. The reading only fills in the form; the person checks it and a correction still goes through the usual approval. Impossible times are dropped, and a photo never removes a Jumuah already listed. Without `GEMINI_API_KEY` the button is hidden.

## Poster and picture

The picture for WhatsApp is only offered while the times are fresh and fit the season, because it cannot be corrected once it is sent. The poster carries no times for the same reason, only a code that opens the page.

## Left for later

Events calendar, questions and answers, statistics for mosques, several caretakers per mosque, donations, native apps, automatic SMS.
