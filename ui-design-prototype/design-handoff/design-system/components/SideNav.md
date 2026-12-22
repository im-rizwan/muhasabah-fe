# SideNav

Persistent navigation for web and iPad: the logo, quiet rows, the active row on `accent-soft` with `accent-ink` words, as the TabBar has it.

- From `bp-expanded`: the menu at `sidebar-width`, names beside the icons.
- From `bp-medium`: an 88px rail, names under the icons, the mark alone at the top.
- Below that there is no side menu: the web shows the TabBar, as the phone does. Never a hidden menu behind a button.

**Provide:** `items` (`[{ id, label, icon }]`), `value` + `onChange` or `defaultValue`, optional `brand` and `footer` (sync and privacy status).

**Do**
- Content to its right sits on `canvas` with `space-16` padding at expanded widths.
- Keep the same destinations as the TabBar, plus Family and Settings.

**Don't**
- No promotional blocks, upgrade prompts or progress checklists in the sidebar.
