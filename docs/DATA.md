# Where the listings come from

`data/seed/mosques.json` is made from OpenStreetMap (data © OpenStreetMap contributors, [ODbL](https://opendatacommons.org/licenses/odbl/)). The map data was current to 24 December 2026. The licence requires the visible credit on the site, and that the listing data itself stays available under the same licence.

Refresh it with `npm run data:fetch`, then `npm run data:build`. Read the list of changes before committing it.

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
