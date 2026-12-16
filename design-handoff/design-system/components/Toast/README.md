# Toast

A brief confirmation after an action, with an optional Undo, or a calm note about a recoverable problem such as a failed sync.

**Provide:** `children` (message), optional `action` + `onAction`, `tone` (`default` · `danger` only for a failure the person must act on now, where something may be lost), `icon` (or `false`).

**Do**
- Keep messages factual and short: "Asr logged", "Reflection saved".
- Offer Undo for every log and deletion; keep toasts on screen at least 5 seconds and pause while focused or hovered.
- For errors, say what is safe and what to do next. A sync that failed loses nothing, so it uses the default tone, like the offline toast: "Couldn't sync. Your entries are safe on this device." with Retry.

**Don't**
- No celebration toasts, confetti or "Great job!". Confirmation is enough.
- Don't use `danger` for anything about the person's worship.

**Placement:** centred, `space-4` from the screen sides, and never over a control. On a screen with the tab bar, 112px from the bottom (just above the capsule). On a screen with a bottom action (Save, Continue), 16px above that action. With neither, 40px from the bottom. One toast at a time, the same width rules everywhere.

**Platforms:** iOS and Android: as above. Web: bottom start, 24px from the edges.
