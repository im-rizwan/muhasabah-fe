# Icon

A minimal line icon from the Muhasabah set: 24px grid, 1.5 stroke, round caps and joins, drawn in `currentColor`.

**Provide:** `name` (one of `Muhasabah.icons`), optional `size` (20 inside buttons, chips and rows; 24 default; 28 in empty states) and `label` when the icon carries meaning on its own (it then gets `role="img"`). Without `label` the icon is hidden from assistive tech, so pair it with visible text.

**Counting:** `plus` and `minus` are the Stepper's buttons; use them nowhere else as decoration.

**Do**
- Colour icons with text tokens: `ink`, `ink-muted`, `accent`, `dawn` for sacred time.
- Keep one stroke weight. Never fill an icon to show selection; change its colour or the surface behind it.

**Don't**
- Don't use emoji, filled glyph sets, flames, trophies, medals or crowns. Nothing in the set rewards or ranks.
- Don't depict people's faces, hands in prayer or the Kaaba as icons; use the abstract arch (`salah`) and open book (`quran`).

**Platforms:** ship the same SVG set on iOS (as template images, so they tint) and Android (as vector drawables). Use SF Symbols or Material Symbols only for system affordances the OS draws itself (share sheet, keyboard accessory).
