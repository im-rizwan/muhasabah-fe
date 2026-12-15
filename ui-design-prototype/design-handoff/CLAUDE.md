# Muhasabah design handoff

This folder is the design source of truth for the Muhasabah app. It is exported from the design canvas and design system; don't edit it by hand. Ask for a fresh export when designs change.

Muhasabah is a private Islamic self-accountability app: people log and reflect on worship, learning, health and daily intentions. The tone is calm and merciful. Nothing judges, ranks, shames or pushes streaks, and a missed day is an invitation to return. Read `design-system/principles.md` before building any screen.

## What's here

| Path | Use it for |
|---|---|
| `design-system/tokens.json` | **The contract.** Colours for the light, dark and high-contrast themes, plus type, spacing, radius, shadow, sizes, layout, durations and easing. Generate the React Native theme from this file; never hard-code a value that exists here. |
| `design-system/principles.md` | Voice, colour, type, spacing, shape, motion, imagery and icon rules, and why. |
| `design-system/1-platforms.md`, `2-patterns.md`, `3-accessibility.md` | Platform conventions (iOS and Android), interaction patterns (codes, limits, errors, deletion, devices, slow loads), and accessibility requirements. |
| `design-system/components/*.md` | One spec per component: when to use it, props, states, dos and don'ts. `props.d.ts` has the prop types. |
| `design-system/web-reference/` | The web implementation of every component (React, `bundle.js` and `bundle.css`). **Reference only**: read it for exact sizes, states and animation, then rebuild natively. Don't import it. |
| `design-system/icons/` | 24px line icons, 1.5 stroke, `currentColor`. `icons.json` has the path data for one `<Icon name>` component built on `react-native-svg`. |
| `screens/auth/` | Every auth screen in flow order: `NN-name.png` (what it must look like) and `NN-name.html` (exact copy, components, props and tokens). `INDEX.md` lists them; `flows.md` maps each step to endpoints, error codes and states. |
| `screens/explorations/` | Early screens showing where the main app is heading (Today, Reflect, Rhythm and others). Direction only: not final and not yet backed by the API. |
| `api/swagger.json` | The backend API (OpenAPI 3). |
| `api/open-issues.md` | Backend questions that are still open. Build against current behaviour and mark the code `// TODO(api-issue-NN)`. |

## Build order (stop for review after each step)

1. **Theme.** Typed theme from `tokens.json`: the `light`, `dark` and `contrast` themes, following the system setting. Load the fonts Newsreader (headings), Figtree (UI) and Amiri (Arabic). Map the type styles (`display`, `title-1`, `title-2`, `quote`, `headline`, `body-lg`, `body`, `label`, `caption`, `overline`, `figure`, `arabic-verse`, `arabic-inline`) to text components. Support Dynamic Type and font scaling.
2. **Basic components** needed by auth: Icon, Button, IconButton, TextField, PasswordField (live requirement ticks), OTPInput (6 boxes, paste and SMS/email autofill), Notice, Toast, Sheet, ListGroup and ListRow, SegmentedControl, RadioGroup, SelectField, Loader and Motif. Match each to its spec and picture, in all three themes.
3. **API layer.** A typed client generated from `swagger.json`. Store tokens in `expo-secure-store`. On a 401, refresh once with `/auth/refresh` (the token rotates every time) and retry. If that fails, show the "Please sign in again" sheet (screen 55) over the current screen, so nothing typed is lost. Map `error.code` values to the states in `flows.md`, and on a 429 read the wait time from the `RateLimit-Reset` header.
4. **Auth flow**, screen by screen, in the order of `screens/auth/INDEX.md`. Each screen must match its picture and include every state shown (errors, loading, limits, done).

## Suggested stack

Expo (managed) with TypeScript, expo-router, TanStack Query, expo-secure-store, react-native-svg, react-native-reanimated (motion), expo-font and expo-localization.

## Rules

- **No invented values.** Colours, spacing, radii, type and durations all come from tokens. If something is missing, ask; don't guess.
- **Copy is designed.** Use the wording from the screen HTML exactly. It is deliberately gentle and never confirms whether an email has an account.
- **Accessibility is required:** touch targets of at least 48pt, labels on every icon-only control, contrast already checked in the tokens, screen-reader order matching visual order, and support for reduced motion (turn off the ambient and entrance animations).
- **Platform feel:** both iOS and Android use the floating capsule tab bar. Otherwise follow `1-platforms.md`: native navigation, sheets, haptics and keyboard behaviour.
- **Danger colour** appears only on the final, irreversible action, such as "Delete my account permanently".
- **Device names:** the sessions list shows device and last-active time only, never a location. Send a readable User-Agent such as `Muhasabah/1.0 (iPhone; iOS 18)`; see `api/open-issues.md`.
