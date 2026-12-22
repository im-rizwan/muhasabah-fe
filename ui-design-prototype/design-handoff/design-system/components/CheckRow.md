# CheckRow

A row to tick off: a Mark at the start, the words, and a chevron that opens the rest. PrayerLog and the task lists are made of it.

**Provide:** `state` (as Mark), `markLabel`, `onMark`, `onPress` with `pressLabel`, `disabled` for something not yet due, and the words as `children`.

**Do**
- Two targets side by side: the circle marks, the rest of the row opens. At least 60px high, with no dead gap between the two.
- Line the circle's edge up with the text inset of other cards (`space-4`).
- Keep a ticked row where it is until the person comes back; it only grows quieter (`ink-muted`). Nothing jumps from under a finger.
- End a list that can grow with an "Add …" row (ListRow `tone="action"`), inside the same card.
