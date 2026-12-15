# Auth flows: endpoints, screens and states

Written alongside the designs. Screen numbers refer to `screens/auth/INDEX.md`.


## Step 0 · First launch

- Flow: Launch (static) → Opening, while GET /v1/auth/session runs (cached token).
- Session valid → onboarding status → Today.
- No token / 401 after refresh → Welcome 1.
- Welcome 1–2: Skip jumps to 3. 'I already have an account' → Sign in.
- Welcome 3: Create account → Step 1; Sign in → Step 3.
- Shown once; later launches go Opening → Sign in or Today.
- If GET /session takes longer than ~5 s (server waking), show 'Waking things up' with the Loader; it can take up to a minute.


## Step 1 · Create account  —  POST /v1/auth/register

- API: email (format email) + password (min 8).
- 201 → Verify email (step 2), email passed along.
- 409 → Notice with Sign in / Reset password.
- 422 → field errors from server, same placement.
- Validate on submit; button never disabled.
- autoComplete: email, new-password.


## Step 2 · Verify email  —  POST /v1/auth/verify-email, /resend-verification

- Arrives from Step 1 with the email. Keyboard opens on the code; iOS offers it from Mail.
- Codes last 10 minutes; sending a new one cancels the old one. Sixth digit submits.
- 200 → tokens stored → Email confirmed → profile (Step 3).
- 422 → one neutral message for wrong or expired ('That code isn't valid or has expired').
- Expired: after 10 minutes the screen says so before anyone types.
- Resend after 60 s; up to 5 codes per 15 min per email → 'That's a few codes in a row', with the wait time (now rare).
- Too many wrong codes → entering is paused for a while.
- 409 already verified → Sign in with a note.


## Step 3 · Your profile  —  POST /v1/users/onboarding, PUT /v1/prayer-times/config

- Three screens, two calls.
- About you + Where you are → POST /users/onboarding (displayName, age, city, country, lat/long if located) on leaving screen 2.
- 409 already onboarded → skip to Today.
- Use my location → iOS permission prompt (system UI, not drawn) → reverse-geocode city/country, keep lat/long.
- Prayer times → PUT /prayer-times/config: AUTOMATIC + apiMethod, or MANUAL + manualTimes (HH:MM). Method suggested from country.
- Preview uses GET /prayer-times/today after a draft save, or a local calculation.
- Finish → Today.


## Step 4 · Sign in  —  POST /v1/auth/login

- From Welcome ('Sign in' / 'I already have an account') or after a session ends.
- autoComplete username + current-password so Keychain and password managers fill both; Face ID autofill on iOS.
- 200 → store tokens → GET /users/onboarding/status: false → Step 3 (profile), true → Today.
- 401 → one Notice under the fields (never says which field is wrong), password kept so it can be revealed and checked; 'Reset password' → Step 5 with email filled.
- Unverified (shown only after the right password) → Notice; the main button becomes 'Send me a code' → POST /resend-verification → Step 2.
- Session ended: arrives from a failed POST /refresh (401); email prefilled, Notice above the fields.
- Wrong passwords 1–4 → the normal 'email or password is incorrect'. A correct password resets the count.
- 5th wrong → 'Let's make sure it's you': the server has already emailed a code; password sign-in is refused (even if correct) until the code is used and a new password set → Reset 1 (code) → Reset 2 (new password) → signed in. Wording never confirms whether the email has an account.
- Deactivated: 'This account is unavailable' + Contact support ([SUPPORT EMAIL] placeholder).
- Staying signed in: up to 7 days of use, renewed quietly; after 7 days away → 'You've been signed out'.
- Validation on submit only; empty fields get the same field errors as Step 1.


## Step 5 · Forgot and reset password (two screens)

- Entry: 'Forgot password?' on Sign in, or from Change password; email carried over.
- Send reset code → always the same vague success (never confirms an account exists).
- 1 · Code is checked first (10-minute life, a new code cancels the old one, same limits and wording as Verify email).
- 2 · New password, same 4 rules. A confirmed code is good for 10 minutes; after that → 'That took a little too long', start again.
- Saving signs this device in, signs out every other device, and also confirms the email if it was never verified (so no Verify step after).
- Done → 'Continue to today'.


## Step 6 · Account, password and devices

- Account: Change password and Signed-in devices under 'Sign-in and security'; 'Sign out of this iPhone' on its own; Delete last.
- Change password: current + new. Errors: wrong current password; same as current; 5 wrong current passwords in 15 min (budget shared with Delete account) → 'Too many attempts'. Success stays signed in here, signs out other devices, toast says so.
- Devices: device or browser name and last active, no location (the server can't know it); this device tagged, others have 'Sign out' (immediate, toast, no confirm: it's undoable by signing in again).
- 'Sign out everywhere' (immediate, includes this device) asks first, because it signs you out here too → Sign in with notice.
- Any device signed out remotely → next request fails refresh → 'Please sign in again' sheet over the current screen.


## Step 7 · Delete account (password, then emailed code)

- 1 · Before you go: what's deleted, that it's immediate, that no copy can be downloaded yet, and 'Sign out instead'.
- 2 · Password only (no typed word). Wrong password → error on the field. 5 wrong in 15 min, shared with Change password → 'Too many attempts'.
- 3 · Code from email, lasts 10 minutes. No resend here: 'Enter your password again' goes back to step 2, which sends a new code.
- Only the final button uses the danger colour. Deletion is immediate; the copy says so twice.
- Done → tokens wiped → goodbye → Welcome on next launch.


## Step 8 · Change email  —  /users/email/request, /users/email/confirm

- Entry: Account › Email.
- New email → POST /users/email/request {newEmail} → code goes to the NEW address (10 minutes; a new code cancels the old one).
- 409 → 'That email can't be used for this account' (doesn't say it belongs to someone).
- 429 → wait time from RateLimit-Reset.
- POST /users/email/confirm {otp} → 200 → back to Account with a toast; sign-in now uses the new email. Other sessions stay signed in.
- Open: no password asked (issue 38); old address not told (issue 38).
