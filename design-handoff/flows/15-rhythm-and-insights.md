# 14 · Rhythm and insights

> Rebuilt on 22 December 2026: see "What changed" in ../README.md. The reports below are still as drawn; the Rhythm page itself is not.


## Rhythm and insights  —  built from every /tracking list with startDate and endDate

Rhythm is the fourth tab. It uses the design system's RhythmCalendar and presence colours (light for nothing logged, deep teal for a full day). No new colours.
Overall shade per day = how many of 9 areas have any entry (prayer, Quran, dhikr, fasts, giving, study, skills, health, tasks): 0 none, 1 for 1–2, 2 for 3–4, 3 for 5–6, 4 for 7 or more. It is not a score. Data: GET /tracking/summary/days?startDate&endDate (counts per area per day, up to 366 days); health = sleep, fitness, nutrition and fitrah. Days before profile createdAt show as before you joined.
Area chips filter the heatmap. Prayer: shade by prayers logged (5 = deepest). Other areas: logged or not.
Week = Sunday to Saturday, opens on the current week (drawn here on the week before so it's full). Month opens on this month; the later arrow is off on the current period. 3 months = the last 3 months to today. Custom opens a sheet with presets (last 30 days, last 3 months, Ramadan, this year) or From and To; days ahead can't be picked; end before start shows an error.
Ranges longer than 14 weeks scroll sideways and open on the most recent weeks.
Tap a day: sheet with what was logged that day, then 'Open this day'.
Look closer opens a report for the same range. Reports count only what was logged: no percentages, no streaks, no 'missed', nothing counted against the person. Bars are plain token bars until the design system has a bar list.

RHYTHM · notes for the backend team
111 (Built 15 Dec, now in main: GET /tracking/summary/days?startDate&endDate returns, per day with entries, counts by area and a total. Up to 366 days.) No summary endpoint. One month's heatmap needs about 15 list calls (one per log type), plus paging. Please add GET /v1/insights/daily?startDate&endDate returning, per day, which areas have entries and the counts the reports use.
112 (Later, not in the first release: no totals endpoint; reports read the list endpoints for the range with startDate and endDate. A totals endpoint can come if that is slow.) Reports need range totals: prayers by name, status, place and focus; Quran by surah and mode; dhikr by type; study minutes by subject; sleep quality; movement by type; tasks by status. A GET /v1/insights/summary?startDate&endDate would save heavy client work.
113 The maximum page limit and total counts aren't documented. A year view needs every log in the range.
114 (Answered 15 Dec: log dates are plain YYYY-MM-DD sent by the app (note 54), so the phone's local date decides the day.) Which day a log belongs to isn't defined. Please store and filter by the person's local date (profile time zone), so logs near midnight or while travelling land on the right square.
115 (Answered 15 Dec: the app works out Hijri dates; the server has none.) Hijri dates are shown on Today and in the day sheet. Decide one source (server or app) so they always agree.
116 (Answered 15 Dec: GET /users/profile returns createdAt, the account start date.) The account's start date isn't returned. Without it, days before someone joined look like empty days.
117 'How your skills moved' needs logs in date order. Please document the sort order, or add a sort parameter.
Design system gaps: RhythmCalendar needs a start date for real day labels (screen readers hear 'Day 1'), month labels for long ranges, a 'before you joined' state and a day tap callback. A bar list component for reports.


## Reports


## States


## Screens on this page

- **RH-Month**: Rhythm · month, everything (390×1700) · [picture](../screens/15-rhythm-and-insights/RH-Month.png) · [source](../screens/15-rhythm-and-insights/source/RH-Month.dc.html)
- **RH-Filter-prayer**: Month · prayer only (390×1100) · [picture](../screens/15-rhythm-and-insights/RH-Filter-prayer.png) · [source](../screens/15-rhythm-and-insights/source/RH-Filter-prayer.dc.html)
- **RH-Week**: Week · each area by day (390×1550) · [picture](../screens/15-rhythm-and-insights/RH-Week.png) · [source](../screens/15-rhythm-and-insights/source/RH-Week.dc.html)
- **RH-Quarter**: Last 3 months (390×1250) · [picture](../screens/15-rhythm-and-insights/RH-Quarter.png) · [source](../screens/15-rhythm-and-insights/source/RH-Quarter.dc.html)
- **RH-Year**: Long range · scrolls sideways (390×1150) · [picture](../screens/15-rhythm-and-insights/RH-Year.png) · [source](../screens/15-rhythm-and-insights/source/RH-Year.dc.html)
- **RH-Custom**: Choose the dates (390×844) · [picture](../screens/15-rhythm-and-insights/RH-Custom.png) · [source](../screens/15-rhythm-and-insights/source/RH-Custom.dc.html)
- **RH-Custom-error**: Choose the dates · end before start (390×844) · [picture](../screens/15-rhythm-and-insights/RH-Custom-error.png) · [source](../screens/15-rhythm-and-insights/source/RH-Custom-error.dc.html)
- **RH-Day**: Tap a day (390×844) · [picture](../screens/15-rhythm-and-insights/RH-Day.png) · [source](../screens/15-rhythm-and-insights/source/RH-Day.dc.html)
- **RH-Shades**: How the shades work (390×844) · [picture](../screens/15-rhythm-and-insights/RH-Shades.png) · [source](../screens/15-rhythm-and-insights/source/RH-Shades.dc.html)
- **RH-Report-prayer**: Report · prayer (390×1800) · [picture](../screens/15-rhythm-and-insights/RH-Report-prayer.png) · [source](../screens/15-rhythm-and-insights/source/RH-Report-prayer.dc.html)
- **RH-Report-quran**: Report · Quran (390×1350) · [picture](../screens/15-rhythm-and-insights/RH-Report-quran.png) · [source](../screens/15-rhythm-and-insights/source/RH-Report-quran.dc.html)
- **RH-Report-worship**: Report · dhikr, fasts and giving (390×1350) · [picture](../screens/15-rhythm-and-insights/RH-Report-worship.png) · [source](../screens/15-rhythm-and-insights/source/RH-Report-worship.dc.html)
- **RH-Report-growth**: Report · study and skills (390×1300) · [picture](../screens/15-rhythm-and-insights/RH-Report-growth.png) · [source](../screens/15-rhythm-and-insights/source/RH-Report-growth.dc.html)
- **RH-Report-health**: Report · health (390×1450) · [picture](../screens/15-rhythm-and-insights/RH-Report-health.png) · [source](../screens/15-rhythm-and-insights/source/RH-Report-health.dc.html)
- **RH-Report-tasks**: Report · intentions and tasks (390×1000) · [picture](../screens/15-rhythm-and-insights/RH-Report-tasks.png) · [source](../screens/15-rhythm-and-insights/source/RH-Report-tasks.dc.html)
- **RH-Empty**: Nothing logged yet (390×1000) · [picture](../screens/15-rhythm-and-insights/RH-Empty.png) · [source](../screens/15-rhythm-and-insights/source/RH-Empty.dc.html)
- **RH-Loading**: Loading (390×1000) · [picture](../screens/15-rhythm-and-insights/RH-Loading.png) · [source](../screens/15-rhythm-and-insights/source/RH-Loading.dc.html)
- **RH-Offline**: Offline (390×1820) · [picture](../screens/15-rhythm-and-insights/RH-Offline.png) · [source](../screens/15-rhythm-and-insights/source/RH-Offline.dc.html)
- **RH-Error**: Couldn’t load these dates (390×1000) · [picture](../screens/15-rhythm-and-insights/RH-Error.png) · [source](../screens/15-rhythm-and-insights/source/RH-Error.dc.html)
