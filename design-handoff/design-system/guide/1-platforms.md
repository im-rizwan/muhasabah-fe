# Platforms

One family, three native homes. What stays identical everywhere: tokens (colour, type, spacing, radius), the icon set, component anatomy, states, voice and the information architecture. What adapts: navigation chrome, gestures, system controls, haptics and density.

## Information architecture

Five top-level destinations on every platform: **Today** · **Worship** (Salah, Quran, dhikr) · **Reflect** (journal) · **Growth** (learning, health, intentions) · **Rhythm** (insights). Family and Settings sit one level away: behind the profile button on phones, at the foot of the SideNav on web.

## iOS

- **Navigation:** TabBar (`platform="ios"`) as a floating capsule inset `space-4` from the edges and 28px above the bottom, the active tab in an `accent-soft` pill (the iOS 26 floating tab bar pattern); standard navigation stack with swipe-back. Large titles in Newsreader (`title-1`, collapsing to `headline` in the inline bar). The bar sits on `canvas` and gains a `line` hairline only when content scrolls beneath it.
- **Lists and settings:** inset grouped style via ListGroup, `radius-md`, `space-4` side margins.
- **Sheets:** use the system sheet with our styling (Sheet `platform="ios"`): grabber, medium and large detents, swipe to dismiss. Confirmation of deletion uses a sheet, not an action sheet, so the copy can be kind and complete.
- **Controls:** native UISwitch, date and time pickers, and keyboard, tinted `accent`. Our Switch component mirrors the native look for web and previews.
- **Type:** map our styles to Dynamic Type text styles so they scale: `display`→largeTitle, `title-1`→title1, `title-2`→title2, `headline`→headline, `body-lg`/`body`→body, `label`→callout, `caption`→caption1, `overline`→caption2. Use UIFontMetrics with our custom fonts.
- **Haptics:** `.light` impact when a Mark marks something done (on Android too) or a log is saved; on rows of choices (the tab bar, segments, section tabs, days, ratings, chips) the lightest tick for each one a finger glides past and a clear one for the one it is let go on or that is tapped, on Android too. No haptics for errors about worship (there are none).
- **System integration:** Home Screen and Lock Screen widgets for next prayer time and today's log (no streak counts); Live Activity is not used for prayer countdowns, which would add pressure. Focus filters respected for notifications.
- **Safe areas:** primary buttons sit `space-4` above the home indicator; content scrolls under the translucent tab bar.

### Liquid Glass (iPhone, iOS 26 and later)

Subtle, the way Apple's own apps and the Claude app use it: the glass comes from the system's chrome, and the screens stay flat.

- **Where:** only two pieces of system chrome. The tab bar is Apple's native tab bar, and sheets are Apple's native sheet. Both take the system Liquid Glass material by themselves. Nothing else changes.
- **Never drawn by us:** no glass, blur or translucent views in content, and no imitation of the material on cards, buttons, chips, toasts, fields, Motif or DayArc. Screens stay on `canvas` with `surface` cards, exactly as on other platforms.
- **Tab bar:** the same four tabs and Quick, order, labels and line icons (as template images), selected tab tinted `accent`, labels in the system font, labels always visible (the bar never minimises), no badges. A press on the open tab returns its stack to the top, as before. The system lays the bar out, so content leaves room for it from the safe area rather than from a fixed 112px.
- **Sheets:** the system sheet sizes itself to its content (large sheets stop at 90% of the screen, never taller than the system allows, and scroll inside), shows the system grabber when the sheet can be dismissed, swipes down to dismiss, keeps clear of the keyboard, and uses the system corner radius. Our title row, body and stacked actions sit inside it unchanged. Sheets that must be answered can't be swiped away.
- **Sacred text:** never sits on glass. A sheet that shows Quran, hadith or dhikr text uses the solid `surface-raised` background (Sheet `solid`). Content scrolling under the tab bar passes beneath the material, as it does under any system bar.
- **Top bars:** the app has no navigation bar; titles live in the content (TabScreen, SettingsScreen and the auth screens), so there is nothing to turn into glass. If a screen ever needs a bar, use the native stack header, which takes the material by itself.
- **Accessibility:** the system handles Reduce Transparency (the material turns solid) and Increase Contrast. Text on the material uses the normal `ink` tokens.
- **Below iOS 26, Android and web:** unchanged. iOS 18 and earlier keep the floating capsule and our own sheet; Android keeps its capsule and M3-style sheet; web keeps SideNav and dialogs.

## Android

- **Navigation:** the same floating capsule as iOS (TabBar `platform="android"`), sitting `space-4` above the gesture handle with content edge to edge beneath it, `accent` ripples and 48dp targets (a deliberate variation on Material's flush bar, for one family across phones); a navigation rail from `bp-medium`; predictive back throughout. Top app bar: large variant with Newsreader `title-1` on top-level screens, small variant with `headline` on detail screens.
- **Edge to edge:** draw behind the status and navigation bars; `canvas` continues under them.
- **Colour:** keep the brand palette instead of Material You dynamic colour, so the warmth survives on every device; follow the system light/dark setting and high-contrast text setting (maps to our `contrast` theme).
- **Controls:** M3 switch shape (track outline off, check thumb on), M3 modal bottom sheet with drag handle (Sheet `platform="android"`), snackbar position for Toast. Buttons keep our `radius-sm` instead of M3 full pills, so buttons look the same family on every platform.
- **Ripples:** tinted `accent` at 12% opacity on surfaces, `on-accent` at 16% on accent fills.
- **Type:** sizes in `sp` so they follow the system font scale up to 200%, with nonlinear scaling honoured.
- **Touch targets:** 48dp minimum (`target-min`) everywhere.
- **Widgets:** a Glance widget for next prayer and today's log, using `surface` and `accent`.

## Web

- **Layout:** SideNav at `sidebar-width` from `bp-expanded`, and as an 88px rail from `bp-medium`; below that the app's own TabBar capsule at the foot of the four tabs' pages, so nothing is hidden behind a menu button. Content area on `canvas` with `space-16` side padding at expanded widths, max `content-max`.
- **Today dashboard:** a 12-column grid at expanded width. Row one: ReturnBanner (when relevant) full width. Row two: PrayerLog (5 columns), intentions and reflection Card (7 columns). Row three: StatCards in three equal columns, then RhythmCalendar showing the whole season. At medium width this collapses to two columns, at compact to one.
- **Reading and writing:** journal, Quran reading and reflection views centre a single column at `reading-max` with wide margins of empty `canvas`; extra width is calm space, never more widgets.
- **Dialogs:** Sheet `platform="web"` renders as a centred dialog at max 560px with right-aligned actions.
- **Input:** full keyboard support with visible focus; shortcuts for power users (`N` new reflection, `L` log next prayer, `/` search), listed under Help. Hover states are subtle (`surface-sunken` or `accent-pressed`), never the only signal.
- **Density:** `control-sm` buttons and chips are allowed for pointer input; touch-capable web stays at `control-md`.

## Tablets

iPad and Android tablets use the web layout logic with native chrome: sidebar (iPad) or navigation rail (Android) from `bp-medium`, two-column dashboard, reading views still capped at `reading-max`.
