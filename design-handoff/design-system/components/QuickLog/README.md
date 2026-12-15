# QuickLog

A grid of tiles that each open one kind of log, for the top of Today and Health.

**Provide:** `items` (`[{ id, icon, label }]`), `columns` (4 default), `label` (accessible name for the group), `onSelect`.

**Behaviour:** square-ish tiles at least 72px tall, icon over a one or two word label, on `surface` with `radius-md`. A tap opens the log Sheet for that kind.

**Do**
- Show four to eight tiles, in the order the person uses them.
- Keep labels to one or two words: "Quran", "Sleep", "Move".

**Don't**
- No counts, ticks or "done" states on tiles. The tile is a way in, not a checklist.
