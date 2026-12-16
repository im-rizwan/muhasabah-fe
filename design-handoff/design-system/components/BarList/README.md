# BarList

Compares a few amounts as horizontal bars: which surahs you spent time with, which topics you studied most.

**Provide:** `items` (`[{ label, value, display? }]`, largest first), `max` (the largest value by default), `label` (accessible name).

**Behaviour:** each row has its label and value on one line and an 8px bar beneath, filled with `presence-3` on a `presence-0` track. Values are tabular figures.

**Do**
- Show three to seven rows. Put "Other" last if you group the rest.
- Use `display` for a readable value ("2 h 30 min").

**Don't**
- No targets, red bars or comparisons with other people. Bars only show where time went.
