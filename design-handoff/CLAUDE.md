# Building Muhasabah from this handoff

This folder is the source of truth for how the app looks and behaves. The app in this repo is Expo (React Native, TypeScript).

## Read first

1. `design-system/README.md`: principles and voice. The principles win every trade-off: mercy before metrics, private by default, no streaks, no red for worship.
2. `design-system/guide/1-platforms.md`, `2-patterns.md`, `3-accessibility.md`.
3. `api.md`: what the backend offers and what it doesn't yet.

## How to read a screen

- The picture (`screens/<page>/<Name>.png`, 2x) is what it should look like at 390 points wide.
- The source (`screens/<page>/source/<Name>.dc.html`) is the exact recipe. `<x-import component-from-global-scope="Muhasabah.Stepper" label="Verses" ...>` means: render the Stepper component with those props. Attributes are kebab-case props (`default-value` = `defaultValue`); `{{name}}` values come from the object returned by `renderVals()` in the script at the bottom of the file. `<sc-for>` repeats, `<sc-if>` shows conditionally. Inline styles only lay out the page (padding, gaps, position); colours and type always come from tokens.
- The flow file for the page (`flows/<page>.md`) says what each action sends to the API and which states exist (empty, loading, offline, error).

## Build order

1. **Tokens.** Turn `design-system/tokens.json` into a typed theme (colours light and dark, spacing, radius, type styles, shadows, motion). Never hard-code a value that a token covers. Load the fonts named in the type tokens.
2. **Icons.** Make an `Icon` component from `design-system/icons/*.svg` (react-native-svg, stroke `currentColor`, 1.5 stroke, 24 grid).
3. **Components.** Build each component in `design-system/components/` as a React Native component with the props in `components/index.d.ts`. Match its README rules and its web reference (`bundle.js`, `bundle.css`) for spacing, states and accessibility. Order: Icon, Button, IconButton, TextField, PasswordField, OTPInput, SelectField, Switch, Chip, SegmentedControl, SectionTabs, RadioGroup, Stepper, Rating, DayStrip, Card, ListGroup, ListRow, StatCard, ProgressArc, BarList, QuickLog, Avatar, MemberSwitcher, Notice, Toast, Sheet, EmptyState, Loader, Skeleton, ReturnBanner, PrayerLog, DayArc, RhythmCalendar, AyahCard, ReflectionField, Motif, TabBar (SideNav is web only).
4. **Shell.** Navigation with the four-tab TabBar (Today, Worship, Growth, Rhythm), sheets, toasts, offline queue and sync.
5. **Auth** (`screens/02-auth`), then **Prayer times** and **Today** (03, 04), then Worship sections (05 to 08), Growth (09 to 12), Settings (13), Connection states (14), Rhythm (15).
6. For each screen: build every state shown on the canvas page (empty, loading, offline, error, saved), not only the main one.

## Rules

- Use components, not one-off styles. If a screen seems to need something no component offers, check open-issues.md and ask rather than inventing.
- Toasts: centred, 16 points from the sides; 112 from the bottom above the tab bar, 16 above a bottom action, otherwise 40. A failed sync uses the default tone.
- Optional fields: "(optional)" after the label, nothing else.
- Sacred text (Quran, hadith, dhikr Arabic) comes from the API or verified sources only, never typed or generated.
- Accessibility: 44 by 44 point targets at least (48dp on Android), labels at every text size, screen reader names as in the component READMEs.
- `screens/01-explorations` are early explorations for reference only; the numbered pages from 02 on are what to build.
