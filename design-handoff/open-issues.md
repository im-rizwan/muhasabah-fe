# Open issues and decisions

## Decided in the review of 15 December

- **Sections inside a tab** use SectionTabs, which scrolls sideways instead of squeezing five labels. SegmentedControl stays for periods and views.
- **Ratings** (prayer presence, sleep) use Rating: five round choices with words at each end, nothing chosen until the person chooses.
- **Counts and minutes** use Stepper. Prayer time adjustments use it signed, from 15 minutes earlier to 15 minutes later.
- **Sync errors** use the default Toast with Retry, like the offline toast, because nothing is lost. The danger tone is kept for failures the person must act on now.
- **Rhythm reports** count days logged, not days out of a total, so gaps are never counted.
- **Rhythm calendars** draw every day as a rounded square, at every size.

## To check with the designer

- The 2x pictures were taken in a web engine, so text rendering differs slightly from iOS and Android. Spacing, sizes and colours are exact.
- The minus icon was added to the icon set for the Stepper. It is in `design-system/icons/minus.svg` but there is no separate artwork file for it in the design system's icon assets.
- Screens in `01-explorations` predate the API check and may not match it.


## Left for after the first release

These come from the design notes. The screens already work without them.

- 3 · Today and daily prayers: 51 (Later, not in the first release: response schemas come with API check row 33.) GET /reference/prayer-statuses has no response schema. The seed has four: PRAYED_ON_TIME, PRAYED_LATE, QADA, MISSED; the design now uses all four (sl1spec). Please still document the list (id, name, sort order) and keep ids stable.
- 3 · Today and daily prayers: 52 (Later, not in the first release: response schemas come with API check row 33.) No list or detail response schemas for any /tracking endpoint. Please document the item shape, including the joined status and location names, so Today doesn't need extra lookups.
- 4 · Other prayers: 62 (Later, not in the first release: one Sunnah type for now.) 'Sunnah' is one type for all the rawatib. People may want Sunnah before Fajr, after Dhuhr and so on. Consider a linked prayerName field, or ship them as separate defaults.
- 5 · Quran: 66 (Later, not in the first release: no verse ranges yet; versesCount only.) Only a count, no verse range. People think 'I read 1 to 10'. Add optional fromVerse and toVerse (versesCount derived), so the app can show where they stopped and suggest where to continue.
- 5 · Quran: 68 (Later, not in the first release: verses only.) No pages unit. Many people count by page (Madani mushaf, 604 pages). Consider pages as an alternative to verses.
- 5 · Quran: 69 (Later, not in the first release: no stats endpoint; the app reads the list with startDate and endDate (up to 100 a page).) Cumulative stats (verses this month, surahs touched) need either a stats endpoint or the full list; paging through everything on each open won't scale.
- 9 · Health: 91 (Later, not in the first release: response schemas come with API check row 33.) /reference/fitness-intensities (and the other reference lists) have no response schema.
- 9 · Health: 92 (Later, not in the first release: no last-done field; the app can ask the list for one practice's recent logs.) No 'last done' per fitrah practice. The app would have to read all history to show it.
- 10 · Intentions and tasks: 98 (Later, not in the first release: one date, no due time or repeat.) Tasks have one date only, no due time and no repeat. Fine for now; say if repeats are planned.
- 13 · Connection: 109 (Later, not in the first release: response schemas come with API check row 33.) /health/db's 503 body isn't described.
- 14 · Rhythm and insights: 112 (Later, not in the first release: no totals endpoint; reports read the list endpoints for the range with startDate and endDate. A totals endpoint can come if that is slow.) Reports need range totals: prayers by name, status, place and focus; Quran by surah and mode; dhikr by type; study minutes by subject; sleep quality; movement by type; tasks by status. A GET /v1/insights/summary?startDate&endDate would save heavy client work.
