# ListRow

One row in a ListGroup: optional leading icon, title, subtitle, trailing value, and a chevron when it opens something.

**Provide:** `title`, optional `icon`, `subtitle`, `value`, `trailing` (a Switch or other control), `chevron`, `onClick`, and `tone="danger"` for an irreversible action such as Delete account (title and icon in `danger`; keep it alone in its own group, last on the screen).

**Do**
- Keep rows at least 52px tall (`target-min` plus breathing room); let titles wrap rather than truncate at large text sizes.
- Mirror the chevron in right-to-left layouts (the component does this).
- A row that opens something is one button for screen readers, read as its title, then its subtitle, then its value ("Prayer times, Calculated for Pune"; the app's ListRow does this), so put nothing in the subtitle that shouldn't be heard.

**Don't**
- Don't put two actions in one row.
