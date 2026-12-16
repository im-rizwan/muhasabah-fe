# PasswordField

A password input with a show/hide toggle and optional live requirements, for sign-in, account creation and password reset.

**Provide:** `label` (defaults to "Password"), `autoComplete` (`current-password` for sign-in, `new-password` for creating or resetting, so password managers offer to save), optional `requirements` (`[{ label, met }]`, shown under the field and announced as done / not yet), `helper`, `error`, and input props.

**Do**
- Show requirements before the person types, and tick each one in `accent-ink` as it is met. Only the backend's real rules belong here. Today: 8–72 characters, an uppercase and a lowercase letter, a number and a symbol; spaces are allowed. Show the 72 limit only as an error if someone reaches it.
- Let people reveal what they typed; no "confirm password" field (reveal is kinder and as safe).
- Keep the error in plain words: "Use at least 8 characters."

**Don't**
- No strength meters with red bars, no "weak" labels, no rules the server does not enforce.
- Never block paste.
