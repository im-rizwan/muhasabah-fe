# ListRow

One row in a ListGroup: optional leading icon, title, subtitle, trailing value, and a chevron when it opens something.

**Provide:** `title`, optional `icon`, `subtitle`, `value`, `trailing` (a Switch or other control), `chevron`, `onClick`, and `tone="danger"` for an irreversible action such as Delete account (title and icon in `danger`; keep it alone in its own group, last on the screen).

**Do**
- Keep rows at least 52px tall (`target-min` plus breathing room); let titles wrap rather than truncate at large text sizes.
- Mirror the chevron in right-to-left layouts (the component does this).

**Don't**
- Don't put two actions in one row.
