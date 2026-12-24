# Where the listings come from

`data/seed/mosques.json` is made from OpenStreetMap (data © OpenStreetMap contributors, [ODbL](https://opendatacommons.org/licenses/odbl/)). The map data was current to 24 December 2026. The licence requires the visible credit on the site, and that the listing data itself stays available under the same licence.

`data/seed/google.json` came from Google Maps on 24 December 2026, by the owner's decision and against Google's terms. It is **not** open data and not covered by the ODbL offer above: keep this repository private while it holds that file. See the last section.

Refresh the OpenStreetMap list with `npm run data:fetch`, then `npm run data:build`. Read the list of changes before committing it.

## What the build does

| Of 3,293 places tagged as mosques | |
|---|---|
| Outside Karachi | 14 left out |
| No name of its own | 324 left out |
| Not a mosque (for example a madrasa or shop tagged as one) | 151 left out |
| Left out for the safety of the people who use them | 2 |
| The same mosque mapped twice | 138 merged |
| **Kept** | **2,664** |

- 350 have an Urdu name, and 80 of those have only an Urdu name.
- **Area** is the nearest named neighbourhood within 2.5 km, which can be the one next door. **Town** is the administrative town the pin falls inside.
- Phone numbers are not imported: many are private mobiles nobody has confirmed.
- No school of thought is stored, shown or offered as a filter.
- OpenStreetMap has almost no jamaat times, so every mosque starts without them. Nothing is guessed.

Anyone can edit OpenStreetMap, so some names are misspelt and some pins are wrong. Corrections made on this site stay on this site. A listing a moderator hides stays hidden when the data is loaded again.

## Listings from Google Maps

A scan of Karachi found about 16,700 places for "masjid", "mosque", "jama masjid" and "مسجد". Kept: open places Google calls a mosque, with a name of their own and a pin of their own, that are not already listed. Set aside: unclear names, pins shared by many places, and anything close to an existing listing under another name.

- Only the name, pin and Google's ID for the place are kept. No phone numbers, reviews or photos.
- School-of-thought and party labels, prayer times and the names of serving imams are taken out of the names. Building sites and places with no name of their own were left out. The same safety rule applies as above, but it can only go by the name.
- Each page says "From Google Maps, not yet checked" until a caretaker or a moderator has seen to it.

### The monthly check

Two schedules on Apify (set up by `scripts/google-schedule.mjs`) search Google Maps again on the 6th of each month, one part of Karachi at a time (eight saved tasks). As each part finishes, Apify calls `/api/google-check` with the run's number, and the site reads that run's results from Apify and checks it is ours. The site holds no key. The code is `src/server/google-check.ts` and `src/lib/google-names.ts`.

- **A mosque Google has added:** waits on the moderators' page until somebody puts it on the map. Anything unclear, or within 60 m of a listing, is not offered.
- **A pin Google has moved by more than 100 m:** becomes a correction for a moderator, unless a caretaker runs the mosque.
- **Never changed:** jamaat times, names, and anything already on the site. "Closed" on Google is ignored, because it was wrong too often when tested.
- `google_places` lists every place already looked at, so nothing is offered twice. It started from `data/seed/google-seen.json`.
- The moderators' page shows when the last check ran and whether a part is missing. Apify keeps results for 7 days, and a call that fails is tried again for about a day.

To take them all off the site at once, and keep them off through later deploys:

```sql
update mosques set status = 'hidden' where google_id is not null and not is_verified;
```

To delete them for good, first empty the list in `data/seed/google.json` and deploy, then delete the rows where `google_id is not null and not is_verified`. That also deletes their jamaat times, corrections and history.
