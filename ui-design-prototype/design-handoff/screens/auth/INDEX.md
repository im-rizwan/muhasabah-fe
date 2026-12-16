# Auth screens, in flow order

Each screen has a picture (`.png`, 2x, 390pt wide) and its source (`.html`). The HTML uses the web reference components (`<x-import component-from-global-scope="Muhasabah.Button" variant="primary">`): read it for exact copy, props, spacing tokens and states. Values like `{{yes}}` come from the `renderVals()` block at the bottom of each file.

| File | What it shows |
|---|---|
| 01-launch | Launch screen (static, iOS storyboard) |
| 02-opening | Opening · while the session is checked |
| 03-welcome-1 | Welcome 1 · the promise |
| 04-welcome-2 | Welcome 2 · what you can track |
| 05-welcome-3 | Welcome 3 · mercy, then create or sign in |
| 06-opening-slow | Opening · slow first load (after ~5 s) |
| 07-register-empty | Create account · empty |
| 08-register-errors | Create account · after submit, invalid |
| 09-register-exists | Create account · 409 email in use |
| 10-register-loading | Create account · submitting |
| 11-verify-entering | Verify · entering the code |
| 12-verify-wrong | Verify · 422 code not valid or expired |
| 13-verify-expired | Verify · code expired (10 minutes) |
| 14-verify-resent | Verify · new code sent |
| 15-verify-limit-codes | Verify · too many codes requested |
| 16-verify-limit-attempts | Verify · 10 wrong codes in 15 min (429) |
| 17-verify-verifying | Verify · confirming |
| 18-verify-done | Verify · email confirmed |
| 19-profile-about | Profile 1 · about you |
| 20-profile-about-errors | Profile 1 · errors |
| 21-profile-where | Profile 2 · where you are |
| 22-profile-where-country | Profile 2 · choosing a country |
| 23-profile-where-found | Profile 2 · location found |
| 24-profile-prayer-auto | Profile 3 · prayer times, calculated (full scroll) |
| 25-profile-prayer-manual | Profile 3 · prayer times, by hand (full scroll) |
| 26-signin-empty | Sign in · empty |
| 27-signin-wrong | Sign in · 401 wrong email or password |
| 28-signin-loading | Sign in · signing in |
| 29-signin-unverified | Sign in · email not confirmed yet |
| 30-signin-ended | Sign in · signed out after 7 days away |
| 31-signin-limited | Sign in · 5th wrong password → verify it's you |
| 32-signin-deactivated | Sign in · account unavailable (deactivated) |
| 33-forgot-empty | Forgot · email (prefilled) |
| 34-forgot-sending | Forgot · sending |
| 35-reset-code | Reset 1 · enter the code |
| 36-reset-code-wrong | Reset 1 · code not valid or expired |
| 37-reset-code-checking | Reset 1 · checking |
| 38-reset-password | Reset 2 · new password |
| 39-reset-password-saving | Reset 2 · saving |
| 40-reset-timeout | Reset 2 · 10 minutes passed |
| 41-reset-done | Reset · done, signed in here, others signed out |
| 42-account | Account |
| 43-signout-confirm | Sign out of this device |
| 44-password | Change password |
| 45-password-wrong | Change password · wrong current password |
| 46-password-same | Change password · same as current |
| 47-password-saving | Change password · saving |
| 48-password-limited | Change password · 5 wrong tries in 15 min |
| 49-password-done | Change password · done (others signed out) |
| 50-devices | Signed-in devices |
| 51-devices-removed | Devices · one signed out, immediately |
| 52-signout-all | Sign out everywhere · confirm |
| 53-signout-all-loading | Sign out everywhere · working |
| 54-signout-all-done | Sign out everywhere · done |
| 55-session-expired | Signed out mid-use · sign in over the screen |
| 56-delete-intro | Delete 1 · before you go |
| 57-delete-confirm | Delete 2 · password |
| 58-delete-confirm-wrong | Delete 2 · wrong password |
| 59-delete-confirm-sending | Delete 2 · sending code |
| 60-delete-confirm-limited | Delete 2 · too many attempts (shared with Change password) |
| 61-delete-code | Delete 3 · code (no resend here) |
| 62-delete-code-wrong | Delete 3 · code not valid or expired |
| 63-delete-code-deleting | Delete 3 · deleting |
| 64-delete-done | Delete · goodbye |
| 65-email | Change email · new address |
| 66-email-inuse | Change email · 409 can’t be used |
| 67-email-sending | Change email · sending code |
| 68-email-limited | Change email · 5 codes in 15 min (429) |
| 69-email-code | Change email · code from new inbox |
| 70-email-code-wrong | Change email · code not valid or expired |
| 71-email-code-confirming | Change email · confirming |
| 72-email-done | Change email · done |
