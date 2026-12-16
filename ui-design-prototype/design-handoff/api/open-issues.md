# API: status and open issues

Copied from the design canvas. Where an item is open, build against the current API behaviour and leave a `// TODO(api-issue-NN)` comment.

```
AUTH API · STATUS after updated API doc (14 Dec)
RESOLVED and designed
10-minute codes, new code cancels old ✓   Limits per email/account ✓   5th wrong password → code emailed (max once per 10 min), unknown emails behave identically ✓   Reset: verify code → resetToken → new password → signed in ✓   Change password returns a fresh session ✓   Sessions list + immediate sign-out ✓   Delete: password then code ✓   429 + RateLimit-Reset, so screens show exact wait times ✓   Change email designed (Step 8) ✓
DECIDED by product
Accepted: immediate deletion, no grace period or export; password composition rules; slow first load until production.
Deferred: Asr method, high-latitude rule, masjid timetables, data export. Support email: none yet, 'Contact support' hidden until one exists.
OPEN
36 Forced resets: anyone can still trigger the 5-wrong-password reset (now max once per 10 min). Please make the email say 'If this wasn't you, your account is safe; just choose a new password.'
38 Change email asks for no password, and the old address isn't told. Someone with an unlocked phone can change the email, then reset the password and take the account. Ask for currentPassword in /users/email/request (same 5-tries budget) and email the old address when it changes.
39 Profile shape doesn't match: User has firstName/lastName, but onboarding and PUT /users/profile take displayName, age, city, country, latitude, longitude, and nothing returns them. The app can't show or edit what people entered, and User has no isOnboarded.
40 Device names: /auth/sessions returns the raw userAgent. Agree on a readable User-Agent from the apps (e.g. 'Muhasabah/1.0 (iPhone; iOS 18)') and parse it server-side, or the list will show things like 'okhttp/4.12'.
41 Schemas for register, reset-password and change password still say only minLength 8; the composition rules are only in prose. Put them in the schemas so client checks match.
42 No server-side resend cooldown: the app keeps its own 60-second wait before 'Send a new code'.
```
