# DayArc

The day drawn as the sun's path from Fajr to Isha, with the five prayers as marks on it and a softly pulsing `dawn` dot for now. It turns a list of times into something you can feel at a glance.

**Provide:** `prayers` (`[{ name, at, status }]`, `at` 0–1 along the day, `status` as in PrayerLog), `now` (0–1), optional `caption` (tracked label) and `title` (serif line inside the arc, usually the next prayer), `ariaLabel`.

**Marks:** `prayed` filled `accent`, `later` `accent-soft` with an `accent` ring, `open` an outlined circle, `upcoming` a faint outline. The travelled part of the path is a solid `accent` line; the rest stays dotted.

**Do**
- Pair it with the PrayerLog (the arc shows the shape of the day, the log is where you act).
- Compute `at` from real prayer times so the spacing is honest: Dhuhr really is far from Fajr.

**Don't**
- Don't use it as a countdown timer or show seconds. "Maghrib in 12 min" is enough.
- Never colour a passed, unlogged prayer as a warning.
