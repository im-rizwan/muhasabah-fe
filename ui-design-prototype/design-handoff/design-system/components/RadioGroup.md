# RadioGroup

One choice from a short list, shown as full-width rows with an optional description: calculation methods, prayer status, study modes.

**Provide:** `options` (`[{ value, label, description?, meta? }]`), `value` + `onChange` or `defaultValue`, `label` (accessible group name).

**Do**
- Put the most likely choice first or mark it with `meta` ("Suggested"), never preselect silently when the choice matters.
- Keep labels short and let `description` carry the detail.

**Don't**
- Don't use for more than about seven options (use SelectField with a Sheet) or for on/off settings (Switch).
