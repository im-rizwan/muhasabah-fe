# SegmentedControl

Two to four mutually exclusive views of the same content: a period, a reading mode.

**Provide:** `options` (`[{ value, label }]`), `value` + `onChange` or `defaultValue`, `label` (accessible group name), and `block` to stretch the control to its container with equal segments (use on phones, so it aligns with the cards below it).

**Do**
- Keep labels to one word where possible; never more than four options.
- Labels stay on one line at every text size, so test the longest at 320 wide.

**Don't**
- Don't use for settings that save (use Switch or a list row) or for top-level navigation.

**Platforms:** iOS renders as a native-feeling segmented control (sliding thumb on `surface-sunken`). Android uses the same component in place of M3 segmented buttons, so the family stays consistent; it keeps M3's 48dp target. Web: arrow keys move between options.
