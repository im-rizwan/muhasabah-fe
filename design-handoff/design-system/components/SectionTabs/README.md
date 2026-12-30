# SectionTabs

Moves between the sections inside one tab, such as Salah, Quran, dhikr, fasting and giving under Worship.

**Provide:** `items` (`[{ id, label }]`), `value` + `onChange` or `defaultValue`, `label` (accessible name, usually the tab's name).

**Behaviour:** a row of text tabs with an `accent` underline on the current one. Labels keep their full width and the row scrolls sideways when they don't fit, so "Giving" is never clipped.

**Do**
- Use one word per label, in the order people use them most.
- Keep it directly under the screen title, full width.

**Don't**
- Don't use SegmentedControl for this: it squeezes five labels into equal slots.
- Don't use it for filters or periods. Those are SegmentedControl.

**Platforms:** iOS and Android draw the same row; Android keeps 48dp targets. Web: a `tablist` of buttons; Tab moves between them.

**Gliding:** A finger can glide along them with the line; where the row is wider than the screen only one that begins on the current tab does, and any other scrolls.
