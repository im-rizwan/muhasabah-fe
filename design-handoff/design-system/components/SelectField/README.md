# SelectField

A field that opens a chooser instead of a keyboard: a searchable Sheet for long lists (countries), a native menu or picker for short ones.

**Provide:** `label`, `value` (shown text) or `placeholder`, `onClick` (open the chooser), optional `icon`, `helper`, `error`, `disabled`.

**Do**
- Use a Sheet with search for lists longer than about 12 options; iOS menus or Android dropdowns for shorter ones.
- Return focus to the field when the chooser closes.

**Don't**
- Don't use it for two to four options; show a SegmentedControl or RadioGroup instead.
