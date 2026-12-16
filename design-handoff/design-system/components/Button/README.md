# Button

The way to do something. Calm by default: one `primary` per view at most, for the thing the screen is for.

**Provide:** `children` (the label), `variant` (`primary` · `secondary` default · `quiet` · `danger` · `danger-quiet`), `size` (`sm` web only · `md` · `lg` for bottom-of-screen actions on phones and everything in Child mode), optional `icon`, `loading`, `block` (full width), and any native button props.

**Labels:** verb first, sentence case, two to three words: "Save reflection", "Log for yesterday", "Begin". Never "Submit", never an exclamation mark, never a guilt hook ("Don't lose your progress").

**Do**
- Use `primary` (`accent` fill, `on-accent` text) for the one forward action. Use `secondary` for alternatives and `quiet` for low-stakes and inline actions.
- Keep `danger` for the confirming button of an irreversible deletion, inside its Sheet.
- Use `danger-quiet` (red text, no fill) for a Remove or Delete that opens that confirmation, at the bottom of an edit screen. A full red block there shouts louder than Save.
- Show `loading` in place, keep the label, and keep the width steady.

**Don't**
- Don't use `danger` for anything about worship (a missed prayer is never an error).
- Don't put two primaries side by side; don't use buttons for navigation between tabs.

**Platforms:** iOS: `lg` block buttons sit above the home indicator with `space-5` side margins; light haptic on primary. Android: same shape (we keep `radius-sm` rather than M3's full pill so the families match), ripple tinted with `accent` at 12%. Web: `md` and `sm`, hover darkens to `accent-pressed`, Enter and Space activate.
