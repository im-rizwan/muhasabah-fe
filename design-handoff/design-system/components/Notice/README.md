# Notice

An inline message that sits inside a form or screen, near what it is about: a server error with a way forward, a confirmation, or a neutral explanation.

**Provide:** `title`, optional `children` (one or two sentences), `tone` (`neutral` default · `danger` for genuine errors · `success` for confirmations), `icon`, `actionLabel` + `onAction` and `secondaryLabel` + `onSecondary` (link-style actions).

**Do**
- Pair every `danger` notice with what to do next ("Sign in instead").
- Place it directly above the field or button it relates to, and move focus to it when it appears after a submit.

**Don't**
- Don't use `danger` for anything about worship, and don't stack notices.
- Don't use it for page-level announcements (ReturnBanner) or transient confirmations (Toast).
