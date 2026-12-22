# Sheet

A focused task that rises over the current screen: logging a prayer, confirming a deletion, choosing a time. Bottom sheet on phones, centred dialog on web (`platform="web"`).

**Provide:** `title`, `children`, optional `actions` (buttons, primary first), `onClose`, `platform` (`ios` · `android` · `web`), `inline` (render in place, for previews).

**Do**
- Give every sheet that can be dismissed the close button in its header (it comes with `onClose`), so the actions hold only what the sheet is for: one primary, and at most one quiet "Clear this log". No Cancel button, except beside the one action of a confirmation ("Sign out of this phone?").
- Keep one decision per sheet; stack phone actions full width, primary on top.
- Let tall content scroll. The sheet stops 44px below the top of the screen, its body scrolls, and the grabber and title stay pinned, so nothing is cut off on small phones or at large text sizes.
- Trap focus while open, return it on close, close on Escape and on scrim tap (except destructive confirmations).

**Don't**
- Don't open a sheet unprompted (no "Rate us", no upsell on launch).

**Platforms:** iOS: `radius-lg`+ top corners, grabber, medium and large detents, swipe down to dismiss. On iPhone with iOS 26 or later the sheet is Apple's native sheet (iPad keeps this one) with the system Liquid Glass material, sized to its content; pass `solid` when it shows Quran, hadith or dhikr text so that text sits on `surface-raised`, never on glass. Android: M3 modal bottom sheet with drag handle and predictive back. Web: `radius-lg` dialog, max 560px, actions right-aligned.
