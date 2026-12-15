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

## What changed since the last handoff

- Worship and Growth switch sections with the new **SectionTabs** (Giving no longer clipped).
- New components: **Stepper** (counts and minutes), **Rating** (1 to 5 with words at each end), **DayStrip** (pick the day of a log), **QuickLog** (tiles on Today and Health), **BarList** (report bars), **Avatar** (initials).
- The tab bar has four tabs: Today, Worship, Growth, Rhythm. Reflect is hidden for the first release.
- Toasts sit in one place on every screen, and a failed sync looks like the calm offline toast.
- Remove buttons on edit screens are quiet red text. Sheets scroll with the title pinned.
- Stat labels are two or three words; "3 months" is "Quarter"; optional fields read "Age (optional)".
- No screen sets its own font size any more; every text style comes from the type tokens.
