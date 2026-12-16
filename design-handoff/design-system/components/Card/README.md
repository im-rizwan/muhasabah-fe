# Card

The resting container: `surface` on `canvas` with a `line` hairline and `radius-md`. No shadow at rest.

**Provide:** `children`, optional `overline` (tracked label), `title` (serif `title-2`), `action` (an IconButton or quiet Button in the header), `tone` (`default` · `raised` for cards on `surface` · `quiet` without fill) and `as` (element, default `section`).

**Do**
- Pad with `space-6`; gap cards by `space-6` on phones and `space-8` on web.
- Give each card one idea and at most one primary action.

**Don't**
- Don't nest cards, add coloured side borders, or use gradients.
- Don't make the whole card tappable *and* put buttons in it.
