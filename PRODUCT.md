# Product

<!-- impeccable:product-schema 1 -->

<!-- Written from docs/product-concept.md, docs/DECISIONS.md, the code and the owner's roadmap of 24 December 2026. Lines marked (inferred) were not stated by the owner. -->

## Platform

web

## Users

- **Worshippers in Karachi**, on a phone, often outdoors, in a hurry or on a weak connection. The job: find a mosque near me and know when jamaat stands there. (situation inferred)
- **People who correct or add a mosque.** They need an account. Many use a mobile number and no email.
- **Caretakers** who look after one mosque's page: set its times, invite other mosques, put up the poster. They are busy and are not technical. (inferred)
- **Moderators** who check claims, new mosques and corrections.

## Product Purpose

A free directory of the mosques of Karachi: find one near you, see when jamaat stands, get there. It should keep itself up to date through volunteers and through mosques vouching for one another, without a paid data team. Success is mosques with times that somebody has recently confirmed, not the number of listings.

## Positioning

It shows the **jamaat** time each mosque keeps, with its date and how sure we are, and never passes off a calculated prayer time as one. Mosques can bring in and vouch for other mosques.

## Operating Context

- Times are kept on a board inside the mosque: clock faces, LED panels or handwriting, often in Urdu or Arabic.
- Fajr, Asr and Isha jamaat times change with the season. Maghrib follows sunset every day. Friday has Jumuah, sometimes more than one.
- Neighbourhoods share news in WhatsApp groups. Hence the picture for WhatsApp and the QR poster for the notice board.
- Ramadan depends on the moon, so a moderator switches it on and off.

## Capabilities and Constraints

- Search by name, area or town, near me, a map, a page for each mosque, corrections, adding a mosque, claiming a page, invites, moderation, poster, picture of the times, and times read from a photo.
- English and Urdu (right to left). Works offline after one visit.
- **Running cost must stay near zero**: free plans only, no paid AI, no SMS.
- Mosque locations come from OpenStreetMap, whose credit must stay visible, and from Google Maps, labelled as not yet checked.
- Nothing publicly shows who runs or edited a mosque.
- No sect or school-of-thought label is stored or shown.
- Words used: jamaat, Jumuah, Zuhr, Asr, "caretaker" (not admin or owner), "correction".
- Planned, not built: a Ramadan mode, catching the next jamaat near me, a Jumuah finder. Later: badges, favourites, a TV display. Undecided: janazah alerts, classes, donation details, questions and answers.

## Brand Commitments

- Name: Muslims of Karachi / مسلمانانِ کراچی.
- Plain, short, respectful wording that somebody reading in a second language can follow. No slogans.

## Evidence on Hand

- About 8,700 mosques, of which only 72 had jamaat times on 25 December 2026. `docs/DATA.md` says where they come from.
- There are no testimonials, partners, photos of mosques or usage figures. Do not invent any.

## Product Principles

1. **Never state a time we are not sure of.** Say how old it is, or show nothing.
2. **The next jamaat first.** Everything else on a page can wait.
3. **Asking for help is part of the product.** An empty mosque page should make it easy to add its times.
4. **It must work on a cheap phone with a weak connection**, and keep what somebody typed.
5. **Urdu is an equal, not a translation layer.**

## Accessibility & Inclusion

- WCAG 2.2 AA is the target. (inferred from how the site is built)
- Older readers and first-time internet users are expected: large touch targets, real words beside icons. (inferred)
- Full keyboard use, right-to-left layout, and respect for reduced motion.
