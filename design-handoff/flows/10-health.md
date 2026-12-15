# 9 · Health


## Health  —  /tracking/sleep, fitness, nutrition, fitrah-practices

Growth › Health brings the four health logs together: one row per thing logged that day, newest day first, and four tiles to log.
Sleep = POST {bedtime, wakeupTime, sleepQuality 1–5, date, notes}. The app works out the hours; the night is filed under the day they woke up. A night can be at most 24 hours (400).
Move = POST /tracking/fitness {fitnessActivityId, fitnessIntensityId, quantity, quantityUnit, date}. quantityUnit is one of minutes, km, laps, steps, reps. Intensity chips from /reference/fitness-intensities: LOW = Light, MEDIUM = Moderate, HIGH = Hard.
Food = POST /tracking/nutrition {nutritionFoodId, quantity as free text, date}.
Fitrah = POST /tracking/fitrah-practices {practices[], date}; several at once, so the button counts them.
Counts are cumulative (time moved, nights logged). No calorie, weight or target anywhere, on purpose.
Times are 24 hour, like the prayer times.

HEALTH · notes for the backend team
86 (Answered 15 Dec: the server files a night under the date the app sends, so the app sends the wake-up day. bedtime and wakeupTime are UTC date-times ending in Z.) Sleep: which day does a night belong to? The app files it under the wake-up day. Please say so in the doc, and say which time zone bedtime and wakeupTime are in (see note 45).
87 (Built 15 Dec, now in main: a night longer than 24 hours gets 400.) Sleep: please return 422 when wakeupTime isn't after bedtime, and cap a night at, say, 24 hours.
88 (Built 15 Dec, now in main: quantityUnit is one of minutes, km, laps, steps, reps (422 otherwise).) Fitness quantityUnit is free text, so 'minutes', 'mins' and 'min' can't be added up. Suggest a small units list (minutes, km, laps, steps, reps) or a default unit per activity.
89 (Answered 15 Dec: nutrition quantity stays free text, up to 50 characters.) Nutrition quantity is free text. Fine for a log, but it can never be totalled. Please confirm that's intended.
90 Fitrah practices[] are strings. Are they practice names or ids? Ids are safer: renaming a custom practice would otherwise break old logs.
91 (Later, not in the first release: response schemas come with API check row 33.) /reference/fitness-intensities (and the other reference lists) have no response schema.
92 (Later, not in the first release: no last-done field; the app can ask the list for one practice's recent logs.) No 'last done' per fitrah practice. The app would have to read all history to show it.
Design system gap: no icon for food or for fitrah. These screens use health and check for now.


## More states and pages


## Screens on this page

- **HL-Health**: Growth › Health (390×1100) · [picture](../screens/10-health/HL-Health.png) · [source](../screens/10-health/source/HL-Health.dc.html)
- **HL-Log-sleep**: Log sleep (390×1000) · [picture](../screens/10-health/HL-Log-sleep.png) · [source](../screens/10-health/source/HL-Log-sleep.dc.html)
- **HL-Sleep-error**: Sleep · woke before going to bed (390×1000) · [picture](../screens/10-health/HL-Sleep-error.png) · [source](../screens/10-health/source/HL-Sleep-error.dc.html)
- **HL-Log-move**: Log movement (390×1100) · [picture](../screens/10-health/HL-Log-move.png) · [source](../screens/10-health/source/HL-Log-move.dc.html)
- **HL-Log-food**: Log food (390×1000) · [picture](../screens/10-health/HL-Log-food.png) · [source](../screens/10-health/source/HL-Log-food.dc.html)
- **HL-Log-fitrah**: Fitrah · several at once (390×844) · [picture](../screens/10-health/HL-Log-fitrah.png) · [source](../screens/10-health/source/HL-Log-fitrah.dc.html)
- **HL-Logged**: Logged · toast with Undo (390×1100) · [picture](../screens/10-health/HL-Logged.png) · [source](../screens/10-health/source/HL-Logged.dc.html)
- **HL-Health-empty**: Health · nothing yet (390×844) · [picture](../screens/10-health/HL-Health-empty.png) · [source](../screens/10-health/source/HL-Health-empty.dc.html)
- **HL-Sleep-edit**: Edit a sleep log (390×1000) · [picture](../screens/10-health/HL-Sleep-edit.png) · [source](../screens/10-health/source/HL-Sleep-edit.dc.html)
- **HL-Move-edit**: Edit a movement log (390×1100) · [picture](../screens/10-health/HL-Move-edit.png) · [source](../screens/10-health/source/HL-Move-edit.dc.html)
- **HL-Food-edit**: Edit a food log (390×1000) · [picture](../screens/10-health/HL-Food-edit.png) · [source](../screens/10-health/source/HL-Food-edit.dc.html)
- **HL-Fitrah-edit**: Edit a fitrah log (390×844) · [picture](../screens/10-health/HL-Fitrah-edit.png) · [source](../screens/10-health/source/HL-Fitrah-edit.dc.html)
- **HL-Loading**: Growth › Health · loading (390×1100) · [picture](../screens/10-health/HL-Loading.png) · [source](../screens/10-health/source/HL-Loading.dc.html)
- **HL-Offline**: Health · saved offline (390×1100) · [picture](../screens/10-health/HL-Offline.png) · [source](../screens/10-health/source/HL-Offline.dc.html)
- **HL-Sync-error**: Growth · couldn’t sync (390×1100) · [picture](../screens/10-health/HL-Sync-error.png) · [source](../screens/10-health/source/HL-Sync-error.dc.html)
