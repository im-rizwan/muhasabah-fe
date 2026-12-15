# 2 · Prayer times


## Prayer times settings  —  GET /prayer-times/config, GET /prayer-times/today

Entry: Settings › Prayer times (Settings sits behind the profile button).
GET /config + GET /today together. Card shows today's five times with each adjustment under it (+2, +10).
Mode switch = PUT /config {calculationMode, apiMethod} for Calculated, or {calculationMode, manualTimes} with all five times for By hand; the API refuses the mode on its own. Switching to Calculated clears the hand-entered times; adjustments are kept. Calculated: method (6 options, the suggested one by country) and location (from the profile, opens Profile › Where you are).
Adjust each prayer: −/+ in 1-minute steps, −15 to +15; shows calculated → new time; Save = PATCH /adjustments; Reset = all zeros. − stops at −15, + at +15.
By hand: five time fields (24-hour HH:MM, same as onboarding). Each saves on its own (PUT /config with all five manualTimes); nothing is sent until all five are filled. Adjust row is hidden here; a Notice says why.
Pull down on the screen (calculated only) = POST /refresh.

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


## States  —  loading, refresh, 400, 404, 503

Loading: method and location come from config; the times card shows Skeletons; show only after 400 ms, like the rest of the app.
Refresh: the system pull gesture with the brand Loader 'Updating times'. On success the card fades to the new times, no toast.
Stale (200 with stale: true): show the times with the same neutral Notice and 'Try again'.
503 (nothing cached on the server for today): keep showing the last times the app has (cached locally) with a neutral Notice and 'Try again'. Never danger red: nothing is lost. If the cached times are from an earlier day, the copy says 'Yesterday's times, usually within a minute or two'.
404 not configured: empty state → the same 'Prayer times' step as onboarding.
400 missing location: empty state → Profile › Where you are; secondary 'Enter times by hand'.
400 manual incomplete: the missing field shows the error; Today shows no times until all five are in.
PT-Service-down follows the shared error pattern on page 0.


## Screens on this page

- **PT-Settings**: Prayer times · calculated (390×844) · [picture](../screens/03-prayer-times/PT-Settings.png) · [source](../screens/03-prayer-times/source/PT-Settings.dc.html)
- **PT-Method**: Calculation method (390×844) · [picture](../screens/03-prayer-times/PT-Method.png) · [source](../screens/03-prayer-times/source/PT-Method.dc.html)
- **PT-Adjust**: Adjust each prayer · editing (390×844) · [picture](../screens/03-prayer-times/PT-Adjust.png) · [source](../screens/03-prayer-times/source/PT-Adjust.dc.html)
- **PT-Adjust-saved**: Adjustments saved (390×844) · [picture](../screens/03-prayer-times/PT-Adjust-saved.png) · [source](../screens/03-prayer-times/source/PT-Adjust-saved.dc.html)
- **PT-Manual**: Entered by hand (390×844) · [picture](../screens/03-prayer-times/PT-Manual.png) · [source](../screens/03-prayer-times/source/PT-Manual.dc.html)
- **PT-Manual-time**: Entered by hand · editing Isha (390×844) · [picture](../screens/03-prayer-times/PT-Manual-time.png) · [source](../screens/03-prayer-times/source/PT-Manual-time.dc.html)
- **PT-Loading**: Loading (390×844) · [picture](../screens/03-prayer-times/PT-Loading.png) · [source](../screens/03-prayer-times/source/PT-Loading.dc.html)
- **PT-Refreshing**: Pulled down · POST /refresh (390×844) · [picture](../screens/03-prayer-times/PT-Refreshing.png) · [source](../screens/03-prayer-times/source/PT-Refreshing.dc.html)
- **PT-Service-down**: 503 · calculation service unavailable (390×1000) · [picture](../screens/03-prayer-times/PT-Service-down.png) · [source](../screens/03-prayer-times/source/PT-Service-down.dc.html)
- **PT-Not-set**: 404 · not set up yet (390×844) · [picture](../screens/03-prayer-times/PT-Not-set.png) · [source](../screens/03-prayer-times/source/PT-Not-set.dc.html)
- **PT-No-location**: 400 · no city on the profile (390×844) · [picture](../screens/03-prayer-times/PT-No-location.png) · [source](../screens/03-prayer-times/source/PT-No-location.dc.html)
- **PT-Manual-incomplete**: 400 · a manual time missing (390×844) · [picture](../screens/03-prayer-times/PT-Manual-incomplete.png) · [source](../screens/03-prayer-times/source/PT-Manual-incomplete.dc.html)
