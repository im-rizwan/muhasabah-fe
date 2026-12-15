# OTPInput

Six boxes for a one-time code (email verification, password reset, account deletion), backed by one real input so paste, autofill from Mail or Messages (`autoComplete="one-time-code"`), the number keypad and screen readers all work.

**Provide:** `value` + `onChange` or `defaultValue`, `onComplete(code)` (fires when the sixth digit lands: submit then), optional `error` (plain words), `disabled` (while verifying), `length` (default 6), `label` (accessible name, default "Verification code"), `showFocus` (draw the focused state in static mockups).

**Do**
- Submit automatically on the sixth digit; keep a visible Confirm button for people who prefer it.
- On error, keep the digits so they can be checked, and offer a new code in the same breath.
- Group as 3 + 3 for readability.

**Don't**
- Don't clear the code on a wrong attempt or move focus away without saying why.
- Don't show a countdown to the code's expiry; show when a new one can be sent instead.
