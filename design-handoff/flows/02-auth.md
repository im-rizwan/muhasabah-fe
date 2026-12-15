# 1 · Auth


## Step 0 · First launch

Flow: Launch (static) → Opening, while GET /v1/auth/session runs (cached token).
Session valid → onboarding status → Today.
No token / 401 after refresh → Welcome 1.
Welcome 1–2: Skip jumps to 3. 'I already have an account' → Sign in.
Welcome 3: Create account → Step 1; Sign in → Step 3.
Shown once; later launches go Opening → Sign in or Today.
If GET /session takes longer than ~5 s (server waking), show 'Waking things up' with the Loader; it can take up to a minute.


## Step 1 · Create account  —  POST /v1/auth/register

API: email (format email) + password (min 8).
201 → Verify email (step 2), email passed along.
409 → Notice with Sign in / Reset password.
422 → field errors from server, same placement.
Validate on submit; button never disabled.
autoComplete: email, new-password.

AUTH API · STATUS after updated API doc (14 Dec)
RESOLVED and designed
10-minute codes, new code cancels old ✓   Limits per email/account ✓   5th wrong password → code emailed (max once per 10 min), unknown emails behave identically ✓   Reset: verify code → resetToken → new password → signed in ✓   Change password returns a fresh session ✓   Sessions list + immediate sign-out ✓   Delete: password then code ✓   429 + RateLimit-Reset, so screens show exact wait times ✓   Change email designed (Step 8) ✓
DECIDED by product
Accepted: immediate deletion, no grace period or export; password composition rules; slow first load until production.
Deferred: Asr method, high-latitude rule, masjid timetables, data export. Support email: none yet, 'Contact support' hidden until one exists.
OPEN
36 (Fixed in the backend 14 Dec, 22:47.) Forced resets: anyone can still trigger the 5-wrong-password reset (now max once per 10 min). Please make the email say 'If this wasn't you, your account is safe; just choose a new password.'
38 (Built and designed 15 Dec: password asked, old address emailed.) Change email asks for no password, and the old address isn't told. Someone with an unlocked phone can change the email, then reset the password and take the account. Ask for currentPassword in /users/email/request (same 5-tries budget) and email the old address when it changes.
39 (Fixed in the backend 14 Dec, 22:47.) Profile shape doesn't match: User has firstName/lastName, but onboarding and PUT /users/profile take displayName, age, city, country, latitude, longitude, and nothing returns them. The app can't show or edit what people entered, and User has no isOnboarded.
40 (Built and designed 15 Dec: deviceName parsed from the User-Agent.) Device names: /auth/sessions returns the raw userAgent. Agree on a readable User-Agent from the apps (e.g. 'Muhasabah/1.0 (iPhone; iOS 18)') and parse it server-side, or the list will show things like 'okhttp/4.12'.
41 (Fixed in the backend 14 Dec, 22:47.) Schemas for register, reset-password and change password still say only minLength 8; the composition rules are only in prose. Put them in the schemas so client checks match.
42 (Answered 15 Dec: no server cooldown; the app keeps its 60-second wait, and the server's rate limits (429 with RateLimit-Reset) still apply.) No server-side resend cooldown: the app keeps its own 60-second wait before 'Send a new code'.


## Step 2 · Verify email  —  POST /v1/auth/verify-email, /resend-verification

Arrives from Step 1 with the email. Keyboard opens on the code; iOS offers it from Mail.
Codes last 10 minutes; sending a new one cancels the old one. Sixth digit submits.
200 → tokens stored → Email confirmed → profile (Step 3).
422 → one neutral message for wrong or expired ('That code isn't valid or has expired').
Expired: after 10 minutes the screen says so before anyone types.
Resend after 60 s; up to 5 codes per 15 min per email → 'That's a few codes in a row', with the wait time (now rare).
Too many wrong codes → entering is paused for a while.
409 already verified → Sign in with a note.


## Step 3 · Your profile  —  POST /v1/users/onboarding, PUT /v1/prayer-times/config

Three screens, two calls.
About you + Where you are → POST /users/onboarding (displayName, age, city, country, lat/long if located) on leaving screen 2.
409 already onboarded → skip to Today.
Use my location → iOS permission prompt (system UI, not drawn) → reverse-geocode city/country, keep lat/long.
Typed city (decided 15 Dec) → the phone looks up its coordinates (CLGeocoder / Android Geocoder) and sends latitude and longitude with city and country, because calculated times need them. No match → ask them to check the city, or offer times by hand.
Prayer times → PUT /prayer-times/config: AUTOMATIC + apiMethod, or MANUAL + manualTimes (HH:MM). Method suggested from country.
Preview uses GET /prayer-times/today after a draft save, or a local calculation.
Finish → Today.


## Step 4 · Sign in  —  POST /v1/auth/login

From Welcome ('Sign in' / 'I already have an account') or after a session ends.
autoComplete username + current-password so Keychain and password managers fill both; Face ID autofill on iOS.
200 → store tokens → GET /users/onboarding/status: false → Step 3 (profile), true → Today.
401 → one Notice under the fields (never says which field is wrong), password kept so it can be revealed and checked; 'Reset password' → Step 5 with email filled.
Unverified (shown only after the right password) → Notice; the main button becomes 'Send me a code' → POST /resend-verification → Step 2.
Session ended: arrives from a failed POST /refresh (401); email prefilled, Notice above the fields.
Wrong passwords 1–4 → the normal 'email or password is incorrect'. A correct password resets the count.
5th wrong → 'Let's make sure it's you': the server has already emailed a code; password sign-in is refused (even if correct) until the code is used and a new password set → Reset 1 (code) → Reset 2 (new password) → signed in. Wording never confirms whether the email has an account.
Deactivated: 'This account is unavailable' + Contact support ([SUPPORT EMAIL] placeholder).
Staying signed in: up to 7 days of use, renewed quietly; after 7 days away → 'You've been signed out'.
Validation on submit only; empty fields get the same field errors as Step 1.


## Step 5 · Forgot and reset password (two screens)

Entry: 'Forgot password?' on Sign in, or from Change password; email carried over.
Send reset code → always the same vague success (never confirms an account exists).
1 · Code is checked first (10-minute life, a new code cancels the old one, same limits and wording as Verify email).
2 · New password, same 4 rules. A confirmed code is good for 10 minutes; after that → 'That took a little too long', start again.
Saving signs this device in, signs out every other device, and also confirms the email if it was never verified (so no Verify step after).
Done → 'Continue to today'.


## Step 6 · Account, password and devices

Account: Change password and Signed-in devices under 'Sign-in and security'; 'Sign out of this iPhone' on its own; Delete last.
Change password: current + new. Errors: wrong current password; same as current; 5 wrong current passwords in 15 min (budget shared with Delete account) → 'Too many attempts'. Success stays signed in here, signs out other devices, toast says so.
Devices: deviceName from /auth/sessions (apps send User-Agent 'Muhasabah/1.0 (iPhone; iOS 18)', shown as 'iPhone · iOS 18'; browsers show as 'Chrome on Windows'; anything else is 'Unknown device') and last active, no location (the server can't know it); this device tagged, others have 'Sign out' (immediate, toast, no confirm: it's undoable by signing in again).
'Sign out everywhere' (immediate, includes this device) asks first, because it signs you out here too → Sign in with notice.
Any device signed out remotely → next request fails refresh → 'Please sign in again' sheet over the current screen.


## Step 7 · Delete account (password, then emailed code)

1 · Before you go: what's deleted, that it's immediate, that no copy can be downloaded yet, and 'Sign out instead'.
2 · Password only (no typed word). Wrong password → error on the field. 5 wrong in 15 min, shared with Change password → 'Too many attempts'.
3 · Code from email, lasts 10 minutes. No resend here: 'Enter your password again' goes back to step 2, which sends a new code.
Only the final button uses the danger colour. Deletion is immediate; the copy says so twice.
Done → tokens wiped → goodbye → Welcome on next launch.


## Step 8 · Change email  —  /users/email/request, /users/email/confirm

Entry: Account › Email.
New email and current password → POST /users/email/request {newEmail, password}. Wrong password → 403 INVALID_PASSWORD, shown under the password field; 5 wrong tries in 15 minutes are shared with change password and delete account (→ ‘Too many attempts’). Correct password → code goes to the NEW address (10 minutes; a new code cancels the old one).
409 → 'That email can't be used for this account' (doesn't say it belongs to someone).
429 → wait time from RateLimit-Reset.
POST /users/email/confirm {otp} → 200 → back to Account with a toast; sign-in now uses the new email. Other sessions stay signed in.
The old address gets an email saying the address changed (issue 38, built).


## Screens on this page

- **Auth-Launch**: Launch screen (static, iOS storyboard) (390×844) · [picture](../screens/02-auth/Auth-Launch.png) · [source](../screens/02-auth/source/Auth-Launch.dc.html)
- **Auth-Opening**: Opening · while the session is checked (390×844) · [picture](../screens/02-auth/Auth-Opening.png) · [source](../screens/02-auth/source/Auth-Opening.dc.html)
- **Auth-Welcome-1**: Welcome 1 · the promise (390×844) · [picture](../screens/02-auth/Auth-Welcome-1.png) · [source](../screens/02-auth/source/Auth-Welcome-1.dc.html)
- **Auth-Welcome-2**: Welcome 2 · what you can track (390×844) · [picture](../screens/02-auth/Auth-Welcome-2.png) · [source](../screens/02-auth/source/Auth-Welcome-2.dc.html)
- **Auth-Welcome-3**: Welcome 3 · mercy, then create or sign in (390×844) · [picture](../screens/02-auth/Auth-Welcome-3.png) · [source](../screens/02-auth/source/Auth-Welcome-3.dc.html)
- **Auth-Opening-slow**: Opening · slow first load (after ~5 s) (390×844) · [picture](../screens/02-auth/Auth-Opening-slow.png) · [source](../screens/02-auth/source/Auth-Opening-slow.dc.html)
- **Auth-Register-empty**: Create account · empty (390×844) · [picture](../screens/02-auth/Auth-Register-empty.png) · [source](../screens/02-auth/source/Auth-Register-empty.dc.html)
- **Auth-Register-errors**: Create account · after submit, invalid (390×844) · [picture](../screens/02-auth/Auth-Register-errors.png) · [source](../screens/02-auth/source/Auth-Register-errors.dc.html)
- **Auth-Register-exists**: Create account · 409 email in use (390×844) · [picture](../screens/02-auth/Auth-Register-exists.png) · [source](../screens/02-auth/source/Auth-Register-exists.dc.html)
- **Auth-Register-loading**: Create account · submitting (390×844) · [picture](../screens/02-auth/Auth-Register-loading.png) · [source](../screens/02-auth/source/Auth-Register-loading.dc.html)
- **Auth-Verify-entering**: Verify · entering the code (390×844) · [picture](../screens/02-auth/Auth-Verify-entering.png) · [source](../screens/02-auth/source/Auth-Verify-entering.dc.html)
- **Auth-Verify-wrong**: Verify · 422 code not valid or expired (390×844) · [picture](../screens/02-auth/Auth-Verify-wrong.png) · [source](../screens/02-auth/source/Auth-Verify-wrong.dc.html)
- **Auth-Verify-expired**: Verify · code expired (10 minutes) (390×844) · [picture](../screens/02-auth/Auth-Verify-expired.png) · [source](../screens/02-auth/source/Auth-Verify-expired.dc.html)
- **Auth-Verify-resent**: Verify · new code sent (390×844) · [picture](../screens/02-auth/Auth-Verify-resent.png) · [source](../screens/02-auth/source/Auth-Verify-resent.dc.html)
- **Auth-Verify-limit-codes**: Verify · too many codes requested (390×844) · [picture](../screens/02-auth/Auth-Verify-limit-codes.png) · [source](../screens/02-auth/source/Auth-Verify-limit-codes.dc.html)
- **Auth-Verify-limit-attempts**: Verify · 10 wrong codes in 15 min (429) (390×844) · [picture](../screens/02-auth/Auth-Verify-limit-attempts.png) · [source](../screens/02-auth/source/Auth-Verify-limit-attempts.dc.html)
- **Auth-Verify-verifying**: Verify · confirming (390×844) · [picture](../screens/02-auth/Auth-Verify-verifying.png) · [source](../screens/02-auth/source/Auth-Verify-verifying.dc.html)
- **Auth-Verify-done**: Verify · email confirmed (390×844) · [picture](../screens/02-auth/Auth-Verify-done.png) · [source](../screens/02-auth/source/Auth-Verify-done.dc.html)
- **Auth-Profile-about**: Profile 1 · about you (390×844) · [picture](../screens/02-auth/Auth-Profile-about.png) · [source](../screens/02-auth/source/Auth-Profile-about.dc.html)
- **Auth-Profile-about-errors**: Profile 1 · errors (390×844) · [picture](../screens/02-auth/Auth-Profile-about-errors.png) · [source](../screens/02-auth/source/Auth-Profile-about-errors.dc.html)
- **Auth-Profile-where**: Profile 2 · where you are (390×844) · [picture](../screens/02-auth/Auth-Profile-where.png) · [source](../screens/02-auth/source/Auth-Profile-where.dc.html)
- **Auth-Profile-where-country**: Profile 2 · choosing a country (390×844) · [picture](../screens/02-auth/Auth-Profile-where-country.png) · [source](../screens/02-auth/source/Auth-Profile-where-country.dc.html)
- **Auth-Profile-where-found**: Profile 2 · location found (390×844) · [picture](../screens/02-auth/Auth-Profile-where-found.png) · [source](../screens/02-auth/source/Auth-Profile-where-found.dc.html)
- **Auth-Profile-prayer-auto**: Profile 3 · prayer times, calculated (full scroll) (390×1140) · [picture](../screens/02-auth/Auth-Profile-prayer-auto.png) · [source](../screens/02-auth/source/Auth-Profile-prayer-auto.dc.html)
- **Auth-Profile-prayer-manual**: Profile 3 · prayer times, by hand (full scroll) (390×1000) · [picture](../screens/02-auth/Auth-Profile-prayer-manual.png) · [source](../screens/02-auth/source/Auth-Profile-prayer-manual.dc.html)
- **Auth-SignIn-empty**: Sign in · empty (390×844) · [picture](../screens/02-auth/Auth-SignIn-empty.png) · [source](../screens/02-auth/source/Auth-SignIn-empty.dc.html)
- **Auth-SignIn-wrong**: Sign in · 401 wrong email or password (390×844) · [picture](../screens/02-auth/Auth-SignIn-wrong.png) · [source](../screens/02-auth/source/Auth-SignIn-wrong.dc.html)
- **Auth-SignIn-loading**: Sign in · signing in (390×844) · [picture](../screens/02-auth/Auth-SignIn-loading.png) · [source](../screens/02-auth/source/Auth-SignIn-loading.dc.html)
- **Auth-SignIn-unverified**: Sign in · email not confirmed yet (390×844) · [picture](../screens/02-auth/Auth-SignIn-unverified.png) · [source](../screens/02-auth/source/Auth-SignIn-unverified.dc.html)
- **Auth-SignIn-ended**: Sign in · signed out after 7 days away (390×844) · [picture](../screens/02-auth/Auth-SignIn-ended.png) · [source](../screens/02-auth/source/Auth-SignIn-ended.dc.html)
- **Auth-SignIn-limited**: Sign in · 5th wrong password → verify it's you (390×844) · [picture](../screens/02-auth/Auth-SignIn-limited.png) · [source](../screens/02-auth/source/Auth-SignIn-limited.dc.html)
- **Auth-SignIn-deactivated**: Sign in · account unavailable (deactivated) (390×844) · [picture](../screens/02-auth/Auth-SignIn-deactivated.png) · [source](../screens/02-auth/source/Auth-SignIn-deactivated.dc.html)
- **Auth-Forgot-empty**: Forgot · email (prefilled) (390×844) · [picture](../screens/02-auth/Auth-Forgot-empty.png) · [source](../screens/02-auth/source/Auth-Forgot-empty.dc.html)
- **Auth-Forgot-sending**: Forgot · sending (390×844) · [picture](../screens/02-auth/Auth-Forgot-sending.png) · [source](../screens/02-auth/source/Auth-Forgot-sending.dc.html)
- **Auth-Reset-code**: Reset 1 · enter the code (390×844) · [picture](../screens/02-auth/Auth-Reset-code.png) · [source](../screens/02-auth/source/Auth-Reset-code.dc.html)
- **Auth-Reset-code-wrong**: Reset 1 · code not valid or expired (390×844) · [picture](../screens/02-auth/Auth-Reset-code-wrong.png) · [source](../screens/02-auth/source/Auth-Reset-code-wrong.dc.html)
- **Auth-Reset-code-checking**: Reset 1 · checking (390×844) · [picture](../screens/02-auth/Auth-Reset-code-checking.png) · [source](../screens/02-auth/source/Auth-Reset-code-checking.dc.html)
- **Auth-Reset-password**: Reset 2 · new password (390×844) · [picture](../screens/02-auth/Auth-Reset-password.png) · [source](../screens/02-auth/source/Auth-Reset-password.dc.html)
- **Auth-Reset-password-saving**: Reset 2 · saving (390×844) · [picture](../screens/02-auth/Auth-Reset-password-saving.png) · [source](../screens/02-auth/source/Auth-Reset-password-saving.dc.html)
- **Auth-Reset-timeout**: Reset 2 · 10 minutes passed (390×844) · [picture](../screens/02-auth/Auth-Reset-timeout.png) · [source](../screens/02-auth/source/Auth-Reset-timeout.dc.html)
- **Auth-Reset-done**: Reset · done, signed in here, others signed out (390×844) · [picture](../screens/02-auth/Auth-Reset-done.png) · [source](../screens/02-auth/source/Auth-Reset-done.dc.html)
- **Auth-Account**: Account (390×844) · [picture](../screens/02-auth/Auth-Account.png) · [source](../screens/02-auth/source/Auth-Account.dc.html)
- **Auth-SignOut-confirm**: Sign out of this device (390×844) · [picture](../screens/02-auth/Auth-SignOut-confirm.png) · [source](../screens/02-auth/source/Auth-SignOut-confirm.dc.html)
- **Auth-Password**: Change password (390×844) · [picture](../screens/02-auth/Auth-Password.png) · [source](../screens/02-auth/source/Auth-Password.dc.html)
- **Auth-Password-wrong**: Change password · wrong current password (390×844) · [picture](../screens/02-auth/Auth-Password-wrong.png) · [source](../screens/02-auth/source/Auth-Password-wrong.dc.html)
- **Auth-Password-same**: Change password · same as current (390×844) · [picture](../screens/02-auth/Auth-Password-same.png) · [source](../screens/02-auth/source/Auth-Password-same.dc.html)
- **Auth-Password-saving**: Change password · saving (390×844) · [picture](../screens/02-auth/Auth-Password-saving.png) · [source](../screens/02-auth/source/Auth-Password-saving.dc.html)
- **Auth-Password-limited**: Change password · 5 wrong tries in 15 min (390×844) · [picture](../screens/02-auth/Auth-Password-limited.png) · [source](../screens/02-auth/source/Auth-Password-limited.dc.html)
- **Auth-Password-done**: Change password · done (others signed out) (390×844) · [picture](../screens/02-auth/Auth-Password-done.png) · [source](../screens/02-auth/source/Auth-Password-done.dc.html)
- **Auth-Devices**: Signed-in devices (390×844) · [picture](../screens/02-auth/Auth-Devices.png) · [source](../screens/02-auth/source/Auth-Devices.dc.html)
- **Auth-Devices-removed**: Devices · one signed out, immediately (390×844) · [picture](../screens/02-auth/Auth-Devices-removed.png) · [source](../screens/02-auth/source/Auth-Devices-removed.dc.html)
- **Auth-SignOut-all**: Sign out everywhere · confirm (390×844) · [picture](../screens/02-auth/Auth-SignOut-all.png) · [source](../screens/02-auth/source/Auth-SignOut-all.dc.html)
- **Auth-SignOut-all-loading**: Sign out everywhere · working (390×844) · [picture](../screens/02-auth/Auth-SignOut-all-loading.png) · [source](../screens/02-auth/source/Auth-SignOut-all-loading.dc.html)
- **Auth-SignOut-all-done**: Sign out everywhere · done (390×844) · [picture](../screens/02-auth/Auth-SignOut-all-done.png) · [source](../screens/02-auth/source/Auth-SignOut-all-done.dc.html)
- **Auth-Session-expired**: Signed out mid-use · sign in over the screen (390×844) · [picture](../screens/02-auth/Auth-Session-expired.png) · [source](../screens/02-auth/source/Auth-Session-expired.dc.html)
- **Auth-Delete-intro**: Delete 1 · before you go (390×844) · [picture](../screens/02-auth/Auth-Delete-intro.png) · [source](../screens/02-auth/source/Auth-Delete-intro.dc.html)
- **Auth-Delete-confirm**: Delete 2 · password (390×844) · [picture](../screens/02-auth/Auth-Delete-confirm.png) · [source](../screens/02-auth/source/Auth-Delete-confirm.dc.html)
- **Auth-Delete-confirm-wrong**: Delete 2 · wrong password (390×844) · [picture](../screens/02-auth/Auth-Delete-confirm-wrong.png) · [source](../screens/02-auth/source/Auth-Delete-confirm-wrong.dc.html)
- **Auth-Delete-confirm-sending**: Delete 2 · sending code (390×844) · [picture](../screens/02-auth/Auth-Delete-confirm-sending.png) · [source](../screens/02-auth/source/Auth-Delete-confirm-sending.dc.html)
- **Auth-Delete-confirm-limited**: Delete 2 · too many attempts (shared with Change password) (390×844) · [picture](../screens/02-auth/Auth-Delete-confirm-limited.png) · [source](../screens/02-auth/source/Auth-Delete-confirm-limited.dc.html)
- **Auth-Delete-code**: Delete 3 · code (no resend here) (390×844) · [picture](../screens/02-auth/Auth-Delete-code.png) · [source](../screens/02-auth/source/Auth-Delete-code.dc.html)
- **Auth-Delete-code-wrong**: Delete 3 · code not valid or expired (390×844) · [picture](../screens/02-auth/Auth-Delete-code-wrong.png) · [source](../screens/02-auth/source/Auth-Delete-code-wrong.dc.html)
- **Auth-Delete-code-deleting**: Delete 3 · deleting (390×844) · [picture](../screens/02-auth/Auth-Delete-code-deleting.png) · [source](../screens/02-auth/source/Auth-Delete-code-deleting.dc.html)
- **Auth-Delete-done**: Delete · goodbye (390×844) · [picture](../screens/02-auth/Auth-Delete-done.png) · [source](../screens/02-auth/source/Auth-Delete-done.dc.html)
- **Auth-Email**: Change email · new address (390×844) · [picture](../screens/02-auth/Auth-Email.png) · [source](../screens/02-auth/source/Auth-Email.dc.html)
- **Auth-Email-inuse**: Change email · 409 can’t be used (390×844) · [picture](../screens/02-auth/Auth-Email-inuse.png) · [source](../screens/02-auth/source/Auth-Email-inuse.dc.html)
- **Auth-Email-sending**: Change email · sending code (390×844) · [picture](../screens/02-auth/Auth-Email-sending.png) · [source](../screens/02-auth/source/Auth-Email-sending.dc.html)
- **Auth-Email-limited**: Change email · 5 codes in 15 min (429) (390×844) · [picture](../screens/02-auth/Auth-Email-limited.png) · [source](../screens/02-auth/source/Auth-Email-limited.dc.html)
- **Auth-Email-code**: Change email · code from new inbox (390×844) · [picture](../screens/02-auth/Auth-Email-code.png) · [source](../screens/02-auth/source/Auth-Email-code.dc.html)
- **Auth-Email-code-wrong**: Change email · code not valid or expired (390×844) · [picture](../screens/02-auth/Auth-Email-code-wrong.png) · [source](../screens/02-auth/source/Auth-Email-code-wrong.dc.html)
- **Auth-Email-code-confirming**: Change email · confirming (390×844) · [picture](../screens/02-auth/Auth-Email-code-confirming.png) · [source](../screens/02-auth/source/Auth-Email-code-confirming.dc.html)
- **Auth-Email-done**: Change email · done (390×844) · [picture](../screens/02-auth/Auth-Email-done.png) · [source](../screens/02-auth/source/Auth-Email-done.dc.html)
