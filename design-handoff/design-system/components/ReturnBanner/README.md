# ReturnBanner

A gentle, dismissible message at the top of Today: welcoming someone back after a gap (`return`), marking sacred time (`sacred`) or sharing a neutral notice (`neutral`).

**Provide:** `title` (serif, short), `children` (one or two sentences), optional `actionLabel` + `onAction` (renders one small Button: primary for `return`, secondary otherwise) or `action` (your own element), `tone`, `icon`, `onDismiss`. It fills its container's width.

**Return copy** greets, removes pressure and offers one small step: "Welcome back. There is nothing to catch up on — begin wherever you are." Never mention how many days were missed.

**Sacred copy** uses `dawn` and `dawn-soft` for Jumu'ah, the last ten nights, Arafah. It invites; it never warns.

On Today it is drawn as a [NoteStrip](../NoteStrip/README.md), which says the same in a line or two.

**Don't**
- Don't stack banners. Show at most one, and let it be dismissed for the day.
- Don't use for errors (use Toast with `danger`).
