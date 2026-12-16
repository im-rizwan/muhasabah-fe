# 0 · Start here


## Start here  —  how to read this canvas before building

WHAT IS HERE
236 phone screens on pages 1 to 14, one page per part of the API. Page 0 (this one) and Explorations are not screens to build.

1 Auth: register, verify, onboarding, sign in, forgot and reset, account, devices, delete, change email
2 Prayer times: method, location, manual times, adjustments
3 Today and daily prayers: the Today tab and logging the five prayers
4 Other prayers: witr, sunnah and nafl, with your own types
5 Quran: reading, memorising and revising, by surah or juz
6 Dhikr: counter that saves as a log
7 Fasts and giving
8 Study and skills, with skill topics
9 Health: sleep, movement, food, fitrah
10 Intentions and tasks
11 Your lists: every /customization list, one pattern
12 Settings and profile
13 Connection: /health and /health/db
14 Rhythm and insights: heatmap by week, month, 3 months, year or custom dates, and one report per area

All 160 API operations (on 90 paths) have at least one screen. Each page's title names the endpoints it uses. The teal note on each page is the spec: entry points, which call each button makes, what each state means. The orange note is open questions for the backend team, numbered 1 to 117 across pages.

HOW THE SCREENS WORK
Phone: iOS, 390 wide. Android is not drawn separately; the design system components take a platform prop.
Build only from the Muhasabah design system: every control on these screens is a design system component, with its tokens. No local colours or one off components.
Tall boards show the whole scrolling page. Boards 844 tall with a sheet show the sheet over the screen behind it.
Sample person and day: Aisha in Pune, Monday 14 December 2026, 4 Rajab 1448, 24 hour times.

PATTERNS THAT REPEAT ON EVERY PAGE
Logging: a sheet opens, Save = POST, then a Toast with Undo (Undo = DELETE of what was just made).
Editing: tapping a logged row opens the same sheet filled in. Save changes = PUT. Clear this log = DELETE, then a Toast with Undo (Undo = POST the same body again).
Lists you own: rename = PUT, remove = DELETE with Undo. A 409 means it is in use: the sheet says so and offers to rename instead.
Loading: the header and switcher stay, the content shows Skeletons, then fades in.
Offline: logging still works; a Toast says it was saved on this device and will sync.
Sync error: the same danger Toast everywhere, with Retry.
Form errors: the message sits under the field. A 422 has code VALIDATION_ERROR and details [{location, path, message}]; path names the field.
Removing an optional choice (place, presence, topic and others) on edit = PUT with that field set to null.
When a screen can't load or update: keep whatever is already on screen, and put one neutral Notice (icon alert) at the top of the content with Try again. Never danger red, because nothing is lost. If there is nothing to keep, an EmptyState sits under the Notice. Drawn on RH-Error, PT-Service-down and SV-Database-down.
Day picker: one sheet for every log, drawn on page 7. Days ahead, and days more than a year back, can't be picked (the API refuses them).
Copy: no streaks, no percentages, no missed, no exclamation marks. Not prayed rather than missed.

OPEN BEFORE OR DURING BUILD
A. Decided 15 Dec: the Reflect tab is hidden for the first release, because the API has nothing for it. The tab bar is Today, Worship, Growth, Rhythm (backend note 57).
B. The API has no response schemas, only request bodies. Field names on screens come from the request bodies and the 7 shared schemas. Ask the backend team for real responses before wiring lists (note 52).
C. Rhythm needs a summary endpoint to be fast. Without it the app reads every /tracking list for the range and counts by day on the phone (notes 111 and 112). The rule for the five shades is a product choice, written on page 14.
D. No push notifications or reminders exist in the API, so none are designed.

DESIGN SYSTEM GAPS (small additions, listed on each page)
Stepper and a minus icon. PrayerLog row tap. Icons for food and fitrah. RhythmCalendar: start date, day and month labels, a before you joined state, day tap. A bar list for reports.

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


## Screens on this page

