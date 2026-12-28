# 3 · Today and daily prayers


## Today and logging a prayer  —  GET /prayer-times/today, GET/POST /tracking/prayers/daily

Today = GET /prayer-times/today + GET /tracking/summary?date=today (every tracker for the day in one call).
DaySlide and PrayerLog use the adjusted times. Status words come from the design system: Prayed, Prayed later, Not prayed · make up when you can, Log when ready, Upcoming.
One tap on a circle = POST {prayerName, prayerStatusId, date} with no other fields; it marks an open prayer Prayed. Toast + Undo (Undo = DELETE). A tap on a logged prayer's circle takes the log back (DELETE), with Undo that restores it whole; a tap on a Not prayed circle marks it Made up (PUT). Prayed later and Not prayed are chosen in the details. (Changed 22 Dec: the circle used to cycle Prayed → Prayed later → Not prayed, so a second tap by mistake logged something untrue.) One log per prayer per day: a POST for a prayer already logged gets 409 PRAYER_ALREADY_LOGGED.
Tap the row (not the circle) = details Sheet: status, place (prayer-locations Chips + 'Add a place'), how present you felt (khushuRating 1–5, labelled Distracted … Fully present, never shown as a score anywhere else), note (≤500). Only status is required. 'Clear this log' = DELETE, back to Log when ready.
Not prayed hides place and presence and says how to make it up; no time limit, no red.
Status to API (decided 15 Dec): Prayed = PRAYED_ON_TIME, Prayed later = PRAYED_LATE, Not prayed = MISSED, Made up = QADA. Made up is picked in the sheet, or by a tap on a missed prayer's circle, when it is prayed after its time. Today shows a Made up log with the Prayed later circle (a fourth look would be a design system change). Rhythm counts it on its own row.
Offline: logs save on the device first; toast says so. Sync error: danger Toast + Retry, entries kept.
Today opens with the whole day as one bar to slide along (DaySlide: the prayers, the routine and the tasks), then the prayers to tick off (PrayerLog), the routine, today's tasks to tick off in place, their own lists, then the intentions held, then the log tiles with Also today under them, so the tiles stay where they are as more is logged. Each tile opens its own log sheet. (Changed 22, 25, 27 and 28 Dec.)

DAILY PRAYERS API · notes for the backend team
51 (Later, not in the first release: response schemas come with API check row 33.) GET /reference/prayer-statuses has no response schema. The seed has four: PRAYED_ON_TIME, PRAYED_LATE, QADA, MISSED; the design now uses all four (sl1spec). Please still document the list (id, name, sort order) and keep ids stable.
52 (Later, not in the first release: response schemas come with API check row 33.) No list or detail response schemas for any /tracking endpoint. Please document the item shape, including the joined status and location names, so Today doesn't need extra lookups.
53 (Built 15 Dec, now in main: a second log for the same prayer and date returns 409 PRAYER_ALREADY_LOGGED; Today treats it as a PUT.) Nothing stops two logs for the same prayer on the same day. Please make (user, date, prayerName) unique and return 409, or have POST update the existing one; Today assumes one per prayer.
54 'date' is a date-time string. Which day does 23:30 count for, in which time zone? Use a plain date (YYYY-MM-DD) for the day the log belongs to.
55 (Built 15 Dec, now in main: GET /tracking/summary?date= returns all 14 lists for one day.) Today needs every tracker for one day: 14 separate list calls. A GET /tracking/day?date= (or /summary) would load Today in one request.
56 Can a log be dated in the future? Please reject dates after today (in the user's time zone) with 422.
57 (Answered 15 Dec: Reflect stays hidden; Rhythm uses GET /tracking/summary/days and the list endpoints.) Reflect and Rhythm tabs have no endpoints at all (reflections, evening prompts, rhythm by day). Decided 15 Dec: Reflect is hidden for the first release, so the tab bar has four tabs. Nothing to save or load them with yet.
58 (Built 15 Dec, now in main: names are checked ignoring case against your items and built-ins: 409.) POST /customization/prayer-locations: is a duplicate name allowed? Return 409 for a name that already exists (ignoring case), so the list stays clean.


## Past days, Friday, returning, first day, loading

Worship › Salah: 7-day strip (today tinted, chosen day filled), the chosen day's PrayerLog, then that day's other prayers. Editing a past day works exactly like today, with no 'late' marker (list call with startDate=endDate=that day).
Friday: the sacred banner (dawn accent, moon) and Jumu'ah in place of Dhuhr (prayerName JUMMAH). Jumu'ah time: see note 50.
Returning after 2+ quiet days: ReturnBanner with one action, the next prayer that's open. No count of days away, no backfill prompt.
First day: every prayer 'Log when ready' or Upcoming; 'Also today' explains itself in one line and keeps the quick-log grid; intentions show one 'Set an intention' chip.
Loading: Loader 'Preparing today' only after 400 ms; content enters with mh-enter.
Hijri date in the overline is calculated on the device (no API for it).


## More states and pages


## Screens on this page

- **TD-Today**: Today · afternoon (full scroll) (390×1500) · [picture](../screens/04-today-and-daily-prayers/TD-Today.png) · [source](../screens/04-today-and-daily-prayers/source/TD-Today.dc.html)
- **TD-Logged**: One tap logs · toast with Undo (390×844) · [picture](../screens/04-today-and-daily-prayers/TD-Logged.png) · [source](../screens/04-today-and-daily-prayers/source/TD-Logged.dc.html)
- **TD-Prayer-detail**: Tap the row · optional details (390×844) · [picture](../screens/04-today-and-daily-prayers/TD-Prayer-detail.png) · [source](../screens/04-today-and-daily-prayers/source/TD-Prayer-detail.dc.html)
- **TD-Prayer-notprayed**: Details · not prayed (390×844) · [picture](../screens/04-today-and-daily-prayers/TD-Prayer-notprayed.png) · [source](../screens/04-today-and-daily-prayers/source/TD-Prayer-notprayed.dc.html)
- **TD-Offline**: Logged while offline (390×844) · [picture](../screens/04-today-and-daily-prayers/TD-Offline.png) · [source](../screens/04-today-and-daily-prayers/source/TD-Offline.dc.html)
- **TD-Sync-error**: Sync didn’t go through (390×844) · [picture](../screens/04-today-and-daily-prayers/TD-Sync-error.png) · [source](../screens/04-today-and-daily-prayers/source/TD-Sync-error.dc.html)
- **TD-Add-place**: Add a place · POST /customization/prayer-locations (390×844) · [picture](../screens/04-today-and-daily-prayers/TD-Add-place.png) · [source](../screens/04-today-and-daily-prayers/source/TD-Add-place.dc.html)
- **TD-Worship-day**: Worship › Salah · any past day (390×1000) · [picture](../screens/04-today-and-daily-prayers/TD-Worship-day.png) · [source](../screens/04-today-and-daily-prayers/source/TD-Worship-day.dc.html)
- **TD-Friday**: Friday · Jumu’ah instead of Dhuhr (full scroll) (390×1500) · [picture](../screens/04-today-and-daily-prayers/TD-Friday.png) · [source](../screens/04-today-and-daily-prayers/source/TD-Friday.dc.html)
- **TD-Return**: Back after a few quiet days (390×844) · [picture](../screens/04-today-and-daily-prayers/TD-Return.png) · [source](../screens/04-today-and-daily-prayers/source/TD-Return.dc.html)
- **TD-First-day**: First day · nothing logged yet (390×1340) · [picture](../screens/04-today-and-daily-prayers/TD-First-day.png) · [source](../screens/04-today-and-daily-prayers/source/TD-First-day.dc.html)
- **TD-Loading**: Loading · after 400 ms (390×844) · [picture](../screens/04-today-and-daily-prayers/TD-Loading.png) · [source](../screens/04-today-and-daily-prayers/source/TD-Loading.dc.html)
- **TD-More**: Today › More (390×844) · [picture](../screens/04-today-and-daily-prayers/TD-More.png) · [source](../screens/04-today-and-daily-prayers/source/TD-More.dc.html)
