# NoteStrip

One low line over a page, about something that isn't the page itself: a greeting, sacred time, something of theirs that waits, a page that couldn't load.

**Provide:** `note` (`{ id, icon, title, words, action, onAction, second, onSecond, tone }`) or null, `onClose(id)`, and `gap`, the gap the column leaves under it. It is drawn on the phone (iPhone, Android) and in the browser alike.

- A title and one short sentence, with the action in the same line: about 60 to 80 high, never a card with buttons. The whole of it does the action.
- The cross is always there, 48 by 48. A press closes it at once, and the page comes up to its place in 220ms (instantly under reduced motion).
- `tone`: `neutral`, `return` (accent) for a welcome, `sacred` (dawn) for Jumu'ah. The last two have their title in the serif.
- From a text size of 1.5 on, the sentence gives way to the title and the action, so that it stays low. A screen reader says all of it.

**On Today** (`features/today/notes.ts`)

- One at a time. After closing one, nothing else comes up that day, except that the day couldn't load.
- Closed, it doesn't come back for the same thing. This is kept on the device, by account.
- One that still matters is a quiet line at the end of Today from then on, and has its place in Settings.
- It is chosen when Today comes into view and never comes in later: that would push the day down under a finger.

**Don't**
- Don't stack them, and don't write a paragraph. What needs one has a page, and the note leads there.
- Don't put Quran or hadith in it: that never gets shortened.
