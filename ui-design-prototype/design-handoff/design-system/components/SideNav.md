# SideNav

Persistent navigation for web and iPad at `bp-medium` and wider: wordmark set in serif, quiet rows, the active row on `surface`.

**Provide:** `items` (`[{ id, label, icon }]`), `value` + `onChange` or `defaultValue`, optional `brand` and `footer` (sync and privacy status).

**Do**
- Width `sidebar-width`; content to its right sits on `canvas` with `space-16` padding at expanded widths.
- Keep the same destinations as the TabBar, plus Family and Settings.

**Don't**
- No promotional blocks, upgrade prompts or progress checklists in the sidebar.
