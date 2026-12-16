# Loader

A small arch whose outline is traced again and again: the brand's Salah shape as a waiting indicator.

**Provide:** optional `label` (a calm sentence, "Preparing today") and `size` (px, default 40).

**Do**
- Prefer Skeleton blocks when the layout is known; use the Loader when it isn't (first launch, a sync, opening a shared family space).
- Show it only after 400ms, so fast loads never flash it.

**Don't**
- Don't use a percentage, a spinner, or phrases like "Almost there!".
