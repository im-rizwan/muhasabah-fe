# RhythmCalendar

A season of days as a quiet grid. It shows how present someone has been, never how many days in a row.

**Provide:** `levels` (one per day, Sunday first: `0`–`4`, or `null` for days ahead), `title`, `summary` (a sentence counting days present), optional `overline`, `action`, and `dayLabel(index)` for accessible names. The weeks fill the card's width with even 6px gaps (cells grow with the card), so pass enough weeks for the space: about 9 on a phone, 13 (a full season) on web.

**Mercy in the grid**
- An empty past day is `presence-0`, a quiet tone just off the resting surface. No grey "missed" cell, no gap highlighting, no broken-chain lines.
- The summary counts days present ("41 days this season"), which never resets. There is no current streak, longest streak or "don't break it" copy anywhere in the product.
- A full empty week (as above) is simply a quiet week. After one, show the ReturnBanner, not a warning.

**Accessibility:** the five steps differ in lightness; every cell has a text label ("Tuesday 12 November: a steady day"), and the summary sentence carries the meaning on its own.

**Platforms:** phones show 7–9 weeks and scroll horizontally to earlier weeks; web shows the full season (13 weeks) with month labels.
