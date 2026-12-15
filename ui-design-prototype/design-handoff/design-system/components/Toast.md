# Toast

A brief confirmation after an action, with an optional Undo, or a recoverable system problem.

**Provide:** `children` (message), optional `action` + `onAction`, `tone` (`default` · `danger` for genuine system errors), `icon` (or `false`).

**Do**
- Keep messages factual and short: "Asr logged", "Reflection saved".
- Offer Undo for every log and deletion; keep toasts on screen at least 5 seconds and pause while focused or hovered.
- For errors, say what is safe and what to do next.

**Don't**
- No celebration toasts, confetti or "Great job!". Confirmation is enough.
- Don't use `danger` for anything about the person's worship.

**Platforms:** iOS: bottom, above the tab bar. Android: M3 snackbar position. Web: bottom start, 24px from the edges.
