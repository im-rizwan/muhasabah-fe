# DayArc

**No longer on Today (27 December):** DaySlide took its place, and the app has no DayArc any more.

The day drawn as the sun's path from Fajr to Isha, with the five prayers as marks on it and a softly pulsing `dawn` dot for now. It turns a list of times into something you can feel at a glance.

**Provide:** `prayers` (`[{ name, at, status }]`, `at` 0–1 along the day, `status` as in PrayerLog), `now` (0–1), optional `title` (serif line inside the arc, usually the next prayer: "Asr at 15:42") and `note` (a quiet line under it: "in 1 h 42 min"), `ariaLabel`.

**Marks:** `prayed` filled `accent`, `later` `accent-soft` with an `accent` ring, `open` an outlined circle, `upcoming` a faint outline. The travelled part of the path is a solid `accent` line; the rest stays dotted.

**Do**
- Put it over the PrayerLog in the same card (the arc shows the shape of the day, the rows under it name the prayers and are where you act). It draws no names of its own.
- Hold it to 360px in a wide card, centred. With large text the words move under the arc.
- Compute `at` from real prayer times so the spacing is honest: Dhuhr really is far from Fajr.

**Don't**
- Don't use it as a countdown timer or show seconds. "Maghrib in 12 min" is enough.
- Never colour a passed, unlogged prayer as a warning.
