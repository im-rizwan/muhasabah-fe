# PrayerLog

The five daily prayers as a calm, private checklist. Tap the marker to log; tap again to cycle through honest states.

**Provide:** `prayers` (`[{ name, arabic?, time, status }]`), optional `onChange(index, status)` and `label`.

**States** (each has a word as well as a mark, so nothing relies on colour):
- `prayed`: filled `accent` circle with a check. "Prayed".
- `later`: `accent-soft` circle with a clock. "Prayed later". For qada and prayers offered after their time.
- `missed`: a quiet `surface-sunken` circle. "Not prayed · make up when you can". Honest, and immediately points to a way back.
- `open`: an empty outlined circle. "Log when ready". The prayer's time has come; no nagging.
- `upcoming`: faint outline, not interactive.

**Do**
- Let people log any past day, without a "late entry" label.
- Keep times local and computed from the person's chosen method; show the method in Settings, not here.

**Don't**
- Never use `danger`, red, crosses or sad faces for `missed`.
- Never show the log to anyone else unless the person has chosen to share it (see Family in Patterns).
