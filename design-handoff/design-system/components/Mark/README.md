# Mark

The circle that says something is done, and the press that makes it so. Prayers, tasks and anything else a person ticks off use this one circle, so it is learned once.

**Provide:** `state`; on the pressable form also `label` (what it marks and where it stands), an optional `hint` for screen readers, and `onPress`. For something counted, `progress` from 0 to 1.

**States** (each row also says its state in words, so nothing relies on colour):
- `open`: a clear 2px ring in `line-strong` on `surface-raised`. It can be marked.
- `due`: the same ring in `accent`. It can be marked, and it is the one for now. One per list at most.
- `done`: a filled `accent` circle with a check.
- `later`: `accent-soft` with an `accent` ring and a clock. Done, after its time.
- `missed`: a quiet `surface-sunken` circle with a short dash. Never red, never a cross.
- `upcoming`: a 10px dot. Not yet, so it never looks like something to press.

**Amounts:** with `progress`, the ring of an open circle fills with `accent` from the top as it grows (33 of 100 dhikr, 3 of 5 verses). At the full amount the state is `done`.

**Feel**
- 30px drawn, always 48 to touch. It gives a little while held (scale 0.9).
- Marking: the fill grows in 260ms with a small settle, the check is drawn a beat later, and one ring of light leaves the circle and is gone. A light tap in the hand on iPhone and Android. Once, never looping.
- Clearing: the fill goes in 120ms, with no haptic. Undo is in the toast.
- On the web, a faint check shows in an open circle under the mouse.
- Under reduced motion every change is instant.

**Do**
- One press marks, the next takes it back. Anything more (prayed later, where, a note) is in the row's details.

**Don't**
- Never cycle through several states on repeated presses: a person who presses twice by mistake should be back where they started.
- No confetti, no sound, no count of what's left.
