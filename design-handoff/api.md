# API used by the screens

The app talks to the Muhasabah backend. This file collects every endpoint the designs name, page by page, and the notes the design review left for the backend team. Each note says in brackets whether it is built, answered or left for later. The backend changes from that review are summarised at the end.

## Endpoints by area

- **Step 8 · Change email** (1 · Auth): /users/email/request, /users/email/confirm
- **Other prayers** (4 · Other prayers): /tracking/prayers/other, /customization/other-prayer-types
- **Quran** (5 · Quran): /tracking/quran, /reference/surahs, /reference/juzz, /reference/quran-activity-types
- **Dhikr** (6 · Dhikr): /tracking/dhikr, /customization/dhikr-types
- **Fasts and giving** (7 · Fasts and giving): /tracking/fasting, /tracking/charity, their types
- **Study** (8 · Study and skills): /tracking/islamic-study, study subjects and modes
- **Skills** (8 · Study and skills): /customization/skills (+ topics), /tracking/skills
- **Health** (9 · Health): /tracking/sleep, fitness, nutrition, fitrah-practices
- **Intentions and tasks** (10 · Intentions and tasks): /customization/intentions, /tracking/intentions, /tracking/tasks
- **Connection** (13 · Connection): /health and /health/db

## Notes for the backend team, by page

### 0 · Start here

API CHECK · 15 Dec
These screens were drawn from the API doc of 14 Dec, 22:19. The backend changed at 22:47; the 160 operations are the same.
FIXED ON THIS CANVAS
Two wrong paths (/tracking/prayers/daily and /tracking/prayers/other). The mode switch body on page 2. The one-year limit on the day picker. The onboarding manual-times line (adjustments only apply to calculated times). Translation added to Quran activities. API values for task status, priority, intensity and Quran activity written into the specs.
ANSWERED BY THE BACKEND CODE
43 adjustments are kept; hand-entered times are cleared when switching to Calculated. 46 /today returns adjusted times. 47 all five manual times are required. 54 log dates are sent as YYYY-MM-DD. 56 dates after tomorrow (UTC) or over a year back get 422. 79 the path is /tracking/skills. 82 a topic from another skill gets 400. 87 400 when waking isn't after bed; no length cap. 90 practices are ids. 93 values in the spec on page 10. 95 400 when the end is before the start. 97 no default status. 100 fixed. 106 renames follow by id. 113 limit up to 100; total and totalPages come back. 117 always newest first, no sort parameter.
AUTH SCREENS (15 Dec)
Change email now asks for the password; device names follow the backend. Issues 36, 38, 39, 40, 41 are fixed.
BUILT ON THE BACKEND, 15 DEC (merged into main)
Rows 15, 20 to 32, 34 to 37, 39 to 41 of the full log; the matching notes on each page say what came back. Not built: 33 (response schemas, later), hiding built-ins and archiving (35) and owed or broken fasts (38), deferred until designed. Also built after the check: a Quran reading longer than its surah is refused (note 65).
DECIDED 15 DEC
Prayer statuses: three taps stay; a missed prayer made up later is saved as Qada and shows as Made up (prayer sheets, Rhythm report). City-only locations: the phone looks up coordinates for a typed city (Where you are screens, onboarding and profile specs). Default lists: the backend seed now has this canvas's lists. Change email: the screens now ask for the current password.
Full log: https://claude.ai/artifact/LWXrtig4ozQ1utgfq3qs7Y

### 1 · Auth

API: email (format email) + password (min 8).
201 → Verify email (step 2), email passed along.
409 → Notice with Sign in / Reset password.
422 → field errors from server, same placement.
Validate on submit; button never disabled.
autoComplete: email, new-password.

### 1 · Auth

AUTH API · STATUS after updated API doc (14 Dec)
RESOLVED and designed
10-minute codes, new code cancels old ✓   Limits per email/account ✓   5th wrong password → code emailed (max once per 10 min), unknown emails behave identically ✓   Reset: verify code → resetToken → new password → signed in ✓   Change password returns a fresh session ✓   Sessions list + immediate sign-out ✓   Delete: password then code ✓   429 + RateLimit-Reset, so screens show exact wait times ✓   Change email designed (Step 8) ✓
DECIDED by product
Accepted: immediate deletion, no grace period or export; password composition rules; slow first load until production.
Deferred: Asr method, high-latitude rule, masjid timetables, data export. Support email: none yet, 'Contact support' hidden until one exists.
OPEN
36 (Fixed in the backend 14 Dec, 22:47.) Forced resets: anyone can still trigger the 5-wrong-password reset (now max once per 10 min). Please make the email say 'If this wasn't you, your account is safe; just choose a new password.'
38 (Built and designed 15 Dec: password asked, old address emailed.) Change email asks for no password, and the old address isn't told. Someone with an unlocked phone can change the email, then reset the password and take the account. Ask for currentPassword in /users/email/request (same 5-tries budget) and email the old address when it changes.
39 (Fixed in the backend 14 Dec, 22:47.) Profile shape doesn't match: User has firstName/lastName, but onboarding and PUT /users/profile take displayName, age, city, country, latitude, longitude, and nothing returns them. The app can't show or edit what people entered, and User has no isOnboarded.
40 (Built and designed 15 Dec: deviceName parsed from the User-Agent.) Device names: /auth/sessions returns the raw userAgent. Agree on a readable User-Agent from the apps (e.g. 'Muhasabah/1.0 (iPhone; iOS 18)') and parse it server-side, or the list will show things like 'okhttp/4.12'.
41 (Fixed in the backend 14 Dec, 22:47.) Schemas for register, reset-password and change password still say only minLength 8; the composition rules are only in prose. Put them in the schemas so client checks match.
42 (Answered 15 Dec: no server cooldown; the app keeps its 60-second wait, and the server's rate limits (429 with RateLimit-Reset) still apply.) No server-side resend cooldown: the app keeps its own 60-second wait before 'Send a new code'.

### 2 · Prayer times

PRAYER TIMES API · notes for the backend team (numbering continues from the auth list)
43 Does PUT /config keep the adjustments and the manual times when the method or mode changes? Not documented. The app assumes adjustments are kept.
44 (Built 15 Dec, now in main: GET /today returns sunrise and tomorrowFajr.) GET /today has no sunrise and no next day. Today needs sunrise (Fajr ends) and tomorrow's Fajr (after Isha the next prayer is tomorrow). Add sunrise and a ?date= parameter, or tomorrowFajr.
45 (Built 15 Dec, now in main: times are HH:MM, 24 hour, local; timezone (IANA) comes back too.) Time format of /today and manualTimes isn't stated. Please confirm HH:MM, 24-hour, in the user's local time, and return the time zone used.
46 Does /today return times with adjustments already applied? Say so in the schema, or return both calculated and adjusted.
47 Can PUT /config save fewer than five manualTimes? The '400 manual times incomplete' on /today suggests yes; the schema should say which fields are required.
48 (Built 15 Dec, now in main: with times cached for today, a failure returns them with stale: true; fresh times have stale: false. Nothing cached is still 503.) 503 from /today gives nothing. Return the last calculated times with stale: true (and lastFetchedAt) so every client doesn't need its own cache.
49 (Answered: /config uses the profile's latitude and longitude; the app now looks them up for a typed city, decided 15 Dec.) Which location does /config need: latitude/longitude, or city and country? A profile with a city but no coordinates is the common case when people type their city.
50 (Built 15 Dec, now in main: jumuah comes back on Fridays (the Dhuhr time), null on other days.) No Jumu'ah time, though daily prayers accept JUMMAH. Add a jummah time on Fridays (manual entry too), or the app reuses Dhuhr.
DESIGN SYSTEM gaps: no stepper (−/+) and no minus icon; drawn here to match IconButton soft. Add Stepper to the system.

### 3 · Today and daily prayers

DAILY PRAYERS API · notes for the backend team
51 (Later, not in the first release: response schemas come with API check row 33.) GET /reference/prayer-statuses has no response schema. The seed has four: PRAYED_ON_TIME, PRAYED_LATE, QADA, MISSED; the design now uses all four (sl1spec). Please still document the list (id, name, sort order) and keep ids stable.
52 (Later, not in the first release: response schemas come with API check row 33.) No list or detail response schemas for any /tracking endpoint. Please document the item shape, including the joined status and location names, so Today doesn't need extra lookups.
53 (Built 15 Dec, now in main: a second log for the same prayer and date returns 409 PRAYER_ALREADY_LOGGED; Today treats it as a PUT.) Nothing stops two logs for the same prayer on the same day. Please make (user, date, prayerName) unique and return 409, or have POST update the existing one; Today assumes one per prayer.
54 'date' is a date-time string. Which day does 23:30 count for, in which time zone? Use a plain date (YYYY-MM-DD) for the day the log belongs to.
55 (Built 15 Dec, now in main: GET /tracking/summary?date= returns all 14 lists for one day.) Today needs every tracker for one day: 14 separate list calls. A GET /tracking/day?date= (or /summary) would load Today in one request.
56 Can a log be dated in the future? Please reject dates after today (in the user's time zone) with 422.
57 (Answered 15 Dec: Reflect stays hidden; Rhythm uses GET /tracking/summary/days and the list endpoints.) Reflect and Rhythm tabs have no endpoints at all (reflections, evening prompts, rhythm by day). Decided 15 Dec: Reflect is hidden for the first release, so the tab bar has four tabs. Nothing to save or load them with yet.
58 (Built 15 Dec, now in main: names are checked ignoring case against your items and built-ins: 409.) POST /customization/prayer-locations: is a duplicate name allowed? Return 409 for a name that already exists (ignoring case), so the list stays clean.

### 4 · Other prayers

OTHER PRAYERS API · notes for the backend team
59 (Built 15 Dec, now in main: rakahs can be 1 to 12.) rakahs minimum is 2, but Witr is often prayed as 1 rakah (and some count Witr separately from Shaf'). Allow 1–12, or Witr can't be logged honestly.
60 (Built 15 Dec, now in main: a type with requiresRakahCount and no rakahs gets 400 RAKAHS_REQUIRED.) If requiresRakahCount is true, the API still accepts a log without rakahs. Enforce it (422), or say it's only a hint for the app.
61 (Built 15 Dec, now in main: the seed now has this canvas's defaults.) Same as 51: other-prayer-types has the CustomizationItem shape documented, but the defaults list itself (names, order) isn't. The design assumes Sunnah, Witr, Duha, Tahajjud, Istikhara.
62 (Later, not in the first release: one Sunnah type for now.) 'Sunnah' is one type for all the rawatib. People may want Sunnah before Fajr, after Dhuhr and so on. Consider a linked prayerName field, or ship them as separate defaults.

### 5 · Quran

QURAN API · notes for the backend team
63 (Built 15 Dec, now in main: /reference/surahs returns number, name, arabicName, meaning, verseCount, juzStart and juzEnd.) /reference/surahs and /reference/juzz have no response schema. The picker needs number, Arabic name, transliterated name, meaning, verse count, and the juz each surah spans. Please document them.
64 (Built 15 Dec, now in main: surahName is filled from surahNumber; a name that disagrees is replaced.) The log takes surahName and surahNumber separately, so they can disagree. Take surahNumber only and join the name from the reference list.
65 (Built 15 Dec: a reading longer than its surah gets 422 VERSES_EXCEED_SURAH with details.verseCount.) versesCount isn't checked against the surah's length (Al-Mulk accepts 40). Please return 422 when it's larger.
66 (Later, not in the first release: no verse ranges yet; versesCount only.) Only a count, no verse range. People think 'I read 1 to 10'. Add optional fromVerse and toVerse (versesCount derived), so the app can show where they stopped and suggest where to continue.
67 (Answered 15 Dec: two logs, as the note says.) A reading that crosses two surahs (end of Al-Kahf into Maryam) needs two logs. Fine for now; worth knowing.
68 (Later, not in the first release: verses only.) No pages unit. Many people count by page (Madani mushaf, 604 pages). Consider pages as an alternative to verses.
69 (Later, not in the first release: no stats endpoint; the app reads the list with startDate and endDate (up to 100 a page).) Cumulative stats (verses this month, surahs touched) need either a stats endpoint or the full list; paging through everything on each open won't scale.

### 6 · Dhikr

DHIKR API · notes for the backend team
70 (Built 15 Dec, now in main: dhikr-types have arabicText, filled for the built-ins and empty for your own. No transliteration yet.) dhikr-types are names only. The counter wants the Arabic text (and optionally a transliteration) for each default. Add arabic and transliteration fields to CustomizationItem, or a separate defaults reference.
71 (Answered 15 Dec: GET /tracking/summary?date= returns the day's dhikr logs; the app adds them up per type.) Two saves of the same dhikr on one day make two rows. Fine, but Today wants a total per type per day; a summary would save adding them up on the device.
72 (Built 15 Dec, now in main: count is capped at 100,000 (422).) No upper limit on count. Consider a sanity cap (say 100,000) with 422, to catch a stuck tap or a typo.

### 10 · Intentions and tasks

Three things, kept apart in the API and together on screen:
1. An intention (customization/intentions): a niyyah in their own words. No defaults.
2. Holding an intention (tracking/intentions): {intentionId, startDate, endDate, date, notes}. Chips Today / This week / This month / Pick dates fill start and end. 'Holding now' = GET /tracking/intentions?startDate=today&endDate=today (holds whose range includes today), the same ones Today shows as 'Holding this week'.
3. Tasks (tracking/tasks): {title, date, intentionId?, taskPriorityId?, taskStatusId?, notes}. Status and importance come from /reference/task-statuses and task-priorities. API values: NOT_STARTED = To do, IN_PROGRESS = Doing, COMPLETED = Done (the finished one); LOW = Low, MEDIUM = Normal, HIGH = High. A task saved with no status has none: send NOT_STARTED.
Marking done = PUT taskStatusId with a Toast and Undo; no confetti, no count of what's left undone.
Tasks on other days = the list by date with startDate/endDate.
Intentions in use can't be removed (409): reword, or show what's linked.


## Backend changes made for these designs

From the backend branch "design-sync-backend" (a summary of its pull request description).

| Row | What changes |
|---|---|
| 15 | Seed syncs all ten built-in lists to the design's lists. Same items renamed in place (Zakah→Zakat, Ayyam Al Bidh→White days, Hadith Studies→Hadith, Reading Book→Book, One on One with Teacher→With a teacher, Lecture Video→Online lecture, Trimming Nails→Clipping nails, plus case fixes). Built-ins no longer listed are set inactive, not deleted. All five built-in other prayers ask for rakahs. |
| 20 | Every tracking PUT accepts null to clear an optional field. |
| 21 | Validation errors keep code VALIDATION_ERROR and add `details: [{location, path, message}]`. |
| 22 | New coordinates drop cached prayer times; a city change without coordinates clears the old coordinates and time zone. |
| 23 | Latitude or longitude of 0 counts as a set location. |
| 24 | One daily prayer log per prayer and date: 409 PRAYER_ALREADY_LOGGED (service check, no DB constraint, since live data may hold duplicates). |
| 25 | Rakahs 1–12; types with requiresRakahCount need rakahs (400 RAKAHS_REQUIRED). |
| 26 | List, skill, topic and intention names are unique ignoring case, including built-ins (409). |
| 27 | /reference/surahs adds meaning, verseCount (6236 total), juzStart, juzEnd. |
| 28 | The server sets surahName from surahNumber; the client's surahName is ignored and marked deprecated. |
| 29 | DhikrType.arabicText (migration), seeded for the built-ins. |
| 30 | /prayer-times/today and /refresh add sunrise (PrayerTime.sunrise, migration), tomorrowFajr, jumuah (Dhuhr on Fridays) and timezone. |
| 31 | GET /tracking/summary?date= returns one day across all 14 lists plus holds covering it. GET /tracking/summary/days?startDate=&endDate= returns, for each day with entries, a count per area and a total, for the Rhythm views (up to 366 days). |
| 32 | Intention list date filter keeps holds whose range overlaps it; start with no end counts as ongoing. |
| 34 | Idempotency-Key header on any signed-in POST (IdempotencyKey table, migration): replay for 24 h, 422 on reuse with another body, 409 while in progress. |
| 35 | Every list item (and skills, topics, intentions) returns usageCount; a blocked remove returns 409 ITEM_IN_USE with details.usageCount. |
| 36 | Docs only: User.createdAt is the account start date. |
| 37 | Caps: dhikr count ≤ 100,000 and study minutes ≤ 1440 (422); a night of sleep over 24 hours gets 400. |
| 39 | When the prayer time service is down, /today returns today's older cached times with `stale: true` instead of 503. |
| 40 | Fitness quantityUnit is one of minutes, km, laps, steps, reps (422 otherwise). |
| 41 | /health no longer returns the environment. |

