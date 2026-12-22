# PrayerLog

The five daily prayers as a calm, private checklist, made of CheckRows. Press a circle to mark a prayer, press it again to take the mark back; press the row for everything else.

**Provide:** `prayers` (`[{ name, arabic?, time, status, due?, note? }]`), optional `onMark(index)`, `onRowPress(index)`, `label`, and a `header` drawn over the rows in the same card (Today puts the DayArc there).

**States** (each has a word as well as a mark, so nothing relies on colour):
- `prayed`: Mark `done`. "Prayed", or "Prayed · Masjid" when a place was logged.
- `later` and `madeUp`: Mark `later`. "Prayed later", "Made up".
- `missed`: Mark `missed`. "Not prayed · make up when you can". Honest, and its circle is the way back: pressing it marks the prayer made up.
- `open`: Mark `open`. "Log when ready". The prayer's time has come; no nagging. The one whose time it is now is `due`: "Now, until 15:42".
- `upcoming`: Mark `upcoming`, the name in `ink-muted`, no words but the time, not interactive.

**Do**
- Let people log any past day, without a "late entry" label.
- Keep times local and computed from the person's chosen method; show the method in Settings, not here.

**Don't**
- Never use `danger`, red, crosses or sad faces for `missed`.
- Never show the log to anyone else unless the person has chosen to share it (see Family in Patterns).
