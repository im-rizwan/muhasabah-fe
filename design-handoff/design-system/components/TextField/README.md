# TextField

A single labelled input for short answers: names, numbers, times.

**Provide:** `label` (always visible: never rely on placeholder alone), optional `helper`, `error`, `placeholder`, `multiline`, and native input props.

**Errors are help, not blame:** say what will work ("Use a whole number of pages, like 1 or 2"), not what went wrong ("Invalid input"). The error colour is `danger`, paired with the message text, never colour alone.

**Do**
- Use the right keyboard (`inputMode`) and autocomplete hints.
- Keep 16px text so iOS Safari doesn't zoom.

**Don't**
- Don't validate while someone is still typing; validate on blur or submit.
