Muhasabah is a private place for honest self-accounting: logging and reflecting on worship, learning, health and daily intentions. It is used on iOS, Android and the web, by individuals and families, from young children to grandparents. Its look is warm and understated: off-white grounds, muted surfaces, hairline borders, one deep teal and clear type. Its rules are about mercy, privacy, sacred time, Arabic text and one family across three platforms.

Read this page first, then **Platforms**, **Patterns** and **Accessibility**. Components live in `components/bundle.js` as `window.Muhasabah` (React 18); every value is a token in `tokens.json` / `tokens.css`.

## Principles

These are the tests every screen must pass. When two pull against each other, the earlier one wins.

1. **Mercy before metrics.** The product exists to help someone return to Allah, not to keep them using an app. Nothing may shame, scold, rank or pressure. A missed day is an invitation to come back, never a loss. *Test: would this screen feel kind to someone who has just had a terrible week?*
2. **Private by default.** Reflection only works when it is safe. Nothing leaves a person's space unless they choose it, and every sharing control says exactly who will see what.
3. **Honest, not judged.** People can record what really happened (a prayer not prayed, a goal let go) in neutral words and neutral colours, and every honest state is paired with a way forward.
4. **Presence over performance.** Count what was done, cumulatively. Measure only against what the person chose for themselves (their routine and goals), and never dwell on a gap: name one at most, with an easy next step beside it. No streaks, leaderboards, percentiles, badges or confetti.
5. **Quiet until needed.** Warm neutrals do almost all the work. Colour points (teal) or marks sacred time (dawn); it never decorates.
6. **One family, native everywhere.** The same tokens, type, icons and voice on every platform; navigation, gestures, sheets and system controls behave the way each platform's people expect.
7. **Legible for everyone.** Design for a 7-year-old learning to pray and a 75-year-old with low vision at the same time. Accessibility is a constraint we start from, not a pass we add.

## Voice and content

Muhasabah speaks like a wise, gentle friend who shares your faith: warm, plain, unhurried, and never preachy.

- **Second person, present tense, sentence case.** "Log Asr", "Your rhythm", "Welcome back."
- **Short.** Most UI strings are under eight words. One idea per sentence.
- **Invite, don't instruct.** "Begin wherever you are." not "You need to catch up." "Log when ready" not "Overdue".
- **Name gaps without weight.** "Not prayed · make up when you can." Never "missed", "failed", "broken", "lost", "behind" or a count of days missed.
- **No hype.** No exclamation marks, superlatives, emoji, "Great job!", "You're on fire", or celebratory copy for worship. A quiet confirmation ("Asr logged") is enough; the reward is not ours to give.
- **Islamic terms as people say them**, transliterated consistently: Salah, Fajr, Dhuhr, Asr, Maghrib, Isha, Jumu'ah, dhikr, adhkar, dua, niyyah, qada, khatm, juz. Add a short gloss the first time a term appears in onboarding, and in Child mode always.
- **Honorifics and names.** Write "Allah". Use ﷺ after the Prophet's name in Arabic contexts and "(peace be upon him)" in long-form English; never abbreviate to "PBUH" in the UI.
- **Sacred text is never ours to write.** Quran and hadith come only from verified sources, always with reference and named translation (see AyahCard). We never generate, paraphrase or summarise them.
- **Children** get even simpler words, more encouragement for effort ("You remembered Allah today"), and never a judgement of their worship.

| Instead of | Write |
| --- | --- |
| You broke your 12-day streak | Welcome back. Begin wherever you are. |
| You missed Asr | Asr · not prayed · make up when you can |
| Top 5% of users this week | You showed up 6 days this week. |
| Don't lose your progress! | Your entries are saved. |
| Invalid input | Use a whole number of pages, like 1 or 2. |

## Colour

The palette is warm neutrals, one deep teal, one warm dawn tone, and a clay red held back for destruction. Three themes: `light` (default), `dark` (follows the system) and `contrast` (follows iOS Increase Contrast, Android high-contrast text and `prefers-contrast: more`; every text pair reaches 7:1).

- **Grounds.** Pages sit on `canvas`, never pure white. Cards and grouped lists use `surface` with a `line` hairline, always a step lighter than `canvas`, so what you can act on comes forward. Inputs, sheets and menus use `surface-raised`. Tracks and wells use `surface-sunken`, and so does anything pressed or hovered on `canvas` or `surface`. Dark mode is warm near-black (`#1a1917`), never blue-grey and never `#000`.
- **Text.** `ink` for content, `ink-muted` for supporting text. Both pass 4.5:1 on all four grounds in light and dark (7:1 in contrast). `ink-disabled` is only for disabled controls.
- **Accent.** `accent` is the only colour that means "this is interactive / selected / yours": the primary button, links, the active tab, selected chips (`accent-soft` fill with `accent-ink` text), the logged-prayer mark and the focus ring. Text on an `accent` fill is always `on-accent` (light in light themes, deep teal in dark), never literal white.
- **Dawn.** `dawn` and `dawn-soft` mark sacred time (Jumu'ah, Ramadan nights, the last third of the night, Arafah). Never a warning, never for errors.
- **Danger.** `danger` is for irreversible deletion and genuine system errors only. It is never used for anything about a person's worship, habits or goals.
- **Presence scale.** `presence-0` to `presence-4` colour the RhythmCalendar by lightness. `presence-0` is a quiet neutral for an empty past day, never a colour that reads as a fault.
- **Overlays.** `scrim` behind sheets and dialogs.
- Colour is never the only signal: every state also has a word, an icon or a shape.

## Typography

Three families, all free and with wide language coverage:

- **Newsreader** (`--font-serif`) for display and reflective moments: screen titles, card titles, prompts, translations of ayat. It gives warmth and quiet authority with a contemplative, bookish edge. Use `display`, `title-1`, `title-2` and `quote`.
- **Figtree** (`--font-sans`) for all interface text: `headline`, `body-lg`, `body`, `label`, `caption`, `overline`, `figure`. Friendly, open, highly legible at small sizes, with clear numerals.
- **Amiri** (`--font-arabic`) for Quranic text and duas (`arabic-verse`) and short Arabic phrases in UI (`arabic-inline`). Arabic always sits one size step above the Latin beside it and gets generous leading for its diacritics.

Rules:
- `body` (16px) is the floor for anything a person needs to read; `caption` (13px) only for metadata. Reflection writing and prompts use `body-lg` at the `reading-max` measure.
- `overline` is the quiet line over a title or a figure: the date, a step, what a number counts. Sentence case; no capitals and no tracking anywhere.
- Sections are named with SectionTitle, the one heading style under a page's title.
- One `display` per screen at most. Hierarchy comes from size, family and space, not from bold everywhere: Figtree tops out at 600.
- Use tabular numerals for times, counts and the `figure` style.
- All sizes are base sizes that scale with the person's text-size setting (see Accessibility).

## Spacing and layout

A 4px base (`space-1` … `space-16`), used generously. The common rhythm is `space-2` within a group, `space-4` between items, `space-6` card padding and gaps on phones, `space-8` between cards on web.

- Phone side margin: `space-4` (`space-5` on wider phones). Content never touches the screen edge.
- Window classes: compact below `bp-medium` (600px), medium to `bp-expanded` (1024px), expanded above. Long-form reading and writing never exceed `reading-max` (680px), at any width.
- Leave space empty on purpose. A calm screen shows fewer things, not smaller things.

## Shape and depth

- Radii are gentle and grow with surface size: `radius-xs` (calendar cells) · `radius-sm` (buttons, fields) · `radius-md` (cards, lists) · `radius-lg` (sheets, dialogs, the AyahCard) · `radius-full` (chips, switches, avatars only).
- Borders, not shadows, separate things at rest: a `line` hairline on `surface`. Use `shadow-overlay` only for what floats (sheets, menus, toasts) and `shadow-raised` for the selected thumb of a segmented control.
- No gradients, glows, glass effects, coloured side-borders on cards, or decorative blobs. One exception: on iPhone with iOS 26 or later, Apple's own tab bar and sheets carry the system Liquid Glass material. We use the system's chrome and never draw, imitate or tint glass ourselves (Platforms → iOS → Liquid Glass).

## Motion

Slow, soft and always optional: the app should feel like it is breathing, never performing. Three layers:

- **Response** (`duration-fast`, 120ms): presses, toggles, the small settle of a prayer mark when it is logged, with a light haptic.
- **Joy** (under a second, once, never in the way of the next press): when something is marked, a few small tiles open round its circle and fade, in the accent. A prayer's have gold (`dawn`) among them and take a little longer. A prayer made up gets the same as one on time.
- **Transition** (`duration-base` 220ms, `duration-slow` 360ms, `ease-standard`): chips, tabs, sheets, pages. Between the five tabs, and between the parts of one, the new page comes in 20px from the side it stands on as the other fades; the pill in the tab bar and the line under the section tabs slide along. Cards arriving on a screen fade up 8px with a 70ms stagger (`mh-enter`, set `--i` per card).
- **Touch** (DaySlide only): the pieces of the day follow the finger on springs, and a wave runs through them when one is done. It is the one place that overshoots, for under two seconds and only from the person's own hand.
- **Ambient** (`duration-ambient`, 6s, always alternating): only inside Motif. Arches breathe by under 2%, the sun or moon drifts 5px, presence squares and stars twinkle on staggered delays. One ambient element per screen at most.

Never: bounce, spring overshoot beyond the 6% settle of a logged mark (DaySlide apart), confetti, parallax tied to scrolling, or anything faster than 120ms or brighter than the palette. Under reduced motion (every platform's setting), ambient motion stops entirely, entrances become instant, and skeletons hold still.

## Iconography

A single custom line set (`assets/Icons`, also built into `Muhasabah.Icon`): 24px grid, 1.5 stroke, round caps and joins, `currentColor`. Motifs are abstract and respectful: an arch for Salah, an open book for the Quran, a seedling for intentions, a crescent for night and sacred time. No emoji, no filled icons for selection, no flames, trophies, medals or crowns, no faces or figures in prayer, and no depiction of the Kaaba or the Prophet ﷺ. Icons sit beside text labels; an icon alone needs an accessible label.

The logo is a closed journal in soft teal, with a folded flap and one gold line: the private book where you keep your own account. It keeps its own colours in every theme, or takes a single colour where only one is allowed. The app icon sits on flat white, `#ffffff`, with no fade or tint. The name beside it is Newsreader 500. No Arabic script, verse or sacred word goes on or beside it.

## Imagery and abstracts

The product's pictures are abstract and made from its own vocabulary, through the Motif component: the arch (Salah), the sun or crescent (the hour), the rhythm squares (presence) and a dotted orbit, in `accent-soft`, `presence-*` and `dawn` only. Motifs follow the time of day (`dawn`, `day`, `dusk`, `night`), and `return` (a doorway with steps of presence leading in) welcomes someone back. They appear as a header band on Today, as the hero of the opening, onboarding and empty screens, and nowhere a person is working.

No stock photos, no people or figures in prayer, no gradients, glows or glass, and never imagery or glass behind sacred text.

## States

Every interactive component defines: rest, hover (web), pressed, focus-visible (2px `focus-ring` with a 2px gap in the ground colour; at least 3:1 on every surface), selected, disabled (`surface-sunken` with `ink-disabled`), loading (in place, width held) and error (help text in `danger` with a word, never colour alone). Data views also define empty (EmptyState), offline ("Saved on this device"), and syncing (a caption, not a spinner).
