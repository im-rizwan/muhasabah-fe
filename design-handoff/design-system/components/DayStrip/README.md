# DayStrip

Picks the day a log belongs to from the last seven days, with today at the end.

**Provide:** `days` (`[{ value, weekday, date, label?, today? }]`, oldest first), `value` + `onChange` or `defaultValue`, `label` ("Day"). Give each day a full `label` ("Tuesday 12 December").

**Behaviour:** seven equal cells, weekday above the date. The chosen day fills with `accent`; today, when not chosen, sits on `accent-soft`. Screen readers hear each day's full label.

**Do**
- Default to today, or to the day the person came from.
- Offer "Another day" as a quiet link for anything older.

**Don't**
- Don't mark days as missed or empty. Every day looks the same until it's chosen.
