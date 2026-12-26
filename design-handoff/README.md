# Muhasabah front end handoff

Everything needed to build the Muhasabah app from the designs: the design system, all 236 screens as pictures and source, the flows behind them, and the API they call.

Built on 15 December 2026 from the "Muhasabah screens" canvas and the "Muhasabah" design system, after the review fixes of the same day.

## What's here

- **CLAUDE.md**: build order and rules for whoever writes the app (a person or Claude Code). Start there.
- **design-system/**: principles and voice (README.md), `tokens.json` and `tokens.css`, the guides (platforms, patterns, accessibility), one folder per component with its rules (README.md) and a web preview, `icons/` (38 SVGs), and the web reference implementation (`components/bundle.js`, `bundle.css`, `index.d.ts` for props).
- **screens/**: one folder per canvas page. Each screen is a PNG at 2x (`Name.png`) and its design source (`source/Name.dc.html`). The source shows exactly which component and props each part uses.
- **flows/**: one file per page with the designer's notes in reading order (what each screen does, what it sends, which errors it shows) and the list of screens on that page.
- **api.md**: endpoints by area, every API note from the design review, and the backend changes made for these designs.
- **open-issues.md**: what is decided, what is left for after the first release, and what to check with the designer.

## What changed on 22 December 2026

Asked for by the owner. Where these differ from an older screen or rule, these win; there are no pictures for them.

- **Plan** is a tab of its own: Routine, Tasks, Goals and Intentions. Growth keeps Study, Skills and Health. A row of section tabs never holds more than fits the narrowest phone without scrolling (five short words at most), so nothing is cut off.
- **Routine and goals:** a person chooses what to do regularly, how much and on which days, and what they are aiming for. A thing is only ever measured against that choice ("5 of 7 days"), never against the whole app or another person. No streaks that reset, no red, no ranking, and never a suggestion to do less of the five prayers.
- **Today** holds everything planned, and all of it can be ticked, counted or changed there.
- **Rhythm** answers: how did it go, what next, and what was reached. Week, month, year or any dates; everything, the routine, a goal, or any mix. A past range is set beside this one as a plain number ("24 in November"), never as a rise or a fall. Any past day opens as a page.
- **Opening pages:** five, one idea each and at most one quote. Every verse and hadith is in `src/features/welcome/sacred.ts` with its source, copied letter for letter; a change needs a second person to compare it. Getting started ends with choosing one to three small things.
- **The time ahead** ("if you're given 63 years") is the one place that counts something down. It is off until asked for, not for anyone under 18, never worded as a prediction, shows no count near or past 63, always ends on today, and one press removes it and the date of birth.

## What changed since the last handoff

- Worship and Growth switch sections with the new **SectionTabs** (Giving no longer clipped).
- New components: **Stepper** (counts and minutes), **Rating** (1 to 5 with words at each end), **DayStrip** (pick the day of a log), **QuickLog** (tiles on Today and Health), **BarList** (report bars), **Avatar** (initials).
- The tab bar has four tabs, Today, Plan, Worship and Rhythm, with the round Quick button beside them (Rizwan's choice, 25 December 2026). Growth opens from Quick, as a page over the tabs: flows/16. Reflect is hidden for the first release.
- Toasts sit in one place on every screen, and a failed sync looks like the calm offline toast.
- Remove buttons on edit screens are quiet red text. Sheets scroll with the title pinned.
- Stat labels are two or three words; "3 months" is "Quarter"; optional fields read "Age (optional)".
- No screen sets its own font size any more; every text style comes from the type tokens.
