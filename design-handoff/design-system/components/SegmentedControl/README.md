# SegmentedControl

Two to four mutually exclusive views of the same content: a period, a reading mode.

**Provide:** `options` (`[{ value, label }]`), `value` + `onChange` or `defaultValue`, `label` (accessible group name), and `block` to stretch the control to its container with equal segments (use on phones, so it aligns with the cards below it).

**Do**
- Keep labels to one word where possible; never more than four options.

**Don't**
- Don't use for settings that save (use Switch or a list row) or for top-level navigation.
- Don't use it to switch between sections of a tab (Salah, Quran, dhikr). Use SectionTabs, which scrolls instead of squeezing labels.
- Don't use it for a 1 to 5 rating. Use Rating.

**Platforms:** iOS renders as a native-feeling segmented control (sliding thumb on `surface-sunken`). Android uses the same component in place of M3 segmented buttons, so the family stays consistent; it keeps M3's 48dp target. Web: arrow keys move between options.

**Gliding:** A finger can glide along it with the thumb, and the segment it is let go on is chosen.
