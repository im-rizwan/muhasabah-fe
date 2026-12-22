# Accessibility

Accessibility and legibility are core qualities of Muhasabah, not a compliance pass. Target: WCAG 2.2 AA everywhere, AAA contrast in the `contrast` theme.

## Contrast

- Every text token meets 4.5:1 on the grounds its usage note names, in `light` and `dark`; 7:1 in `contrast`. Borders that carry meaning (`line-strong`), the `focus-ring`, icons and the darker presence steps meet 3:1.
- `line` is decorative only; a control is never bounded by `line` alone.
- Placeholder text uses `ink-muted` (4.5:1), so it is readable, but fields always have a visible label too.
- Status is never colour alone: prayer states have words and marks, selected chips have a check, errors have text.

## Text size and reflow

- All type scales with the system: Dynamic Type on iOS (up to AX5), font scale on Android (up to 200%), browser zoom and text-only zoom to 200% on web.
- Labels that share one fixed row stop growing where a word would break or be cut: SegmentedControl at 135% (then they shrink to fit), DayStrip weekdays at 120% and dates at 150%. Everything else wraps; a Button's label wraps centred.
- At large sizes, rows wrap rather than truncate, horizontal layouts stack vertically, and the tab bar keeps labels (iOS long-press large-content viewer).
- Never set text in images. Never cap line height in a way that clips diacritics.

## Arabic, Urdu and right-to-left

- Components use logical properties (`margin-inline-start`, `inset-inline-end`) so the whole interface mirrors when the app language is Arabic or Urdu. Directional icons (chevrons, back) mirror; clocks, checks and the book do not.
- Arabic text inside an English interface is wrapped in `lang="ar" dir="rtl"`, so screen readers switch voice and bidi stays correct.
- Arabic is never letter-spaced, uppercased, italicised or set in the Latin families. Leading stays generous (`arabic-verse` 52px on 28px).
- Quranic text is shown with full diacritics; a setting offers a larger Arabic size independent of UI text size.

## Screen readers

- Every control has an accessible name; IconButton requires `label`.
- PrayerLog marks announce prayer, state and action ("Asr: Not prayed, make up when you can. Change"). RhythmCalendar cells announce the date and level; the summary sentence carries the meaning without the grid.
- ProgressArc is a single image with a text equivalent ("Khatm this Ramadan: 12 of 30").
- Toasts use `role="status"`; errors use `role="alert"`. Sheets trap focus and return it on close.

## Touch, pointer and keyboard

- Minimum target `target-min` (48px) on touch platforms, including the PrayerLog marks (36px visual inside a 48px hit area) and IconButtons.
- Keyboard: everything reachable in logical order; focus visible with the 2px `focus-ring` and 2px gap; Escape closes sheets; arrow keys move within segmented controls and radio groups.
- No gesture is the only way to do something: swipe actions also exist as buttons.

## Motion and time

- Respect reduced-motion settings on all platforms: no movement, fades only.
- No time limits on any task. Toasts stay at least 5 seconds and pause while hovered or focused; Undo is always also available from the entry itself.
- No flashing, no autoplaying animation, no countdowns.

## Cognitive load

- One primary action per screen; plain words; consistent placement across platforms.
- Islamic terms glossed for those still learning; Child mode simplifies further.
- Destructive actions are confirmed in plain language and can be undone where possible.

## Checking

Before a screen ships: check both themes and the contrast theme; run VoiceOver, TalkBack and a browser screen reader through the primary task; test at the largest text size and at 320px width; test in Arabic (RTL); test with reduced motion on.
