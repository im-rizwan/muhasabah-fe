# Patterns

How components combine into the moments that matter. Each pattern names the components and tokens it uses.

## Today

The home screen answers one question: *what could I do next, gently?* From top: greeting in `display` serif with the Hijri and Gregorian date in `caption`, beside the Motif for the hour; a ReturnBanner if one applies; the DaySlide with the prayer that comes next; the PrayerLog; today's intentions as Chips; one Card inviting the evening reflection; an AyahCard on Fridays and in Ramadan. Nothing on Today shows totals from previous days.

## Logging

- One tap logs (PrayerLog mark, Chip). A Toast confirms with Undo. No modal, no celebration.
- Every log can be edited or added for any past day, without a "late" marker. Honesty should never cost extra steps.
- Optional detail (in congregation, on time, a note) is in a Sheet reached from the row, never required.
- Mark an optional field one way only: "(optional)" after its label, as in "Age (optional)". No helper line, no caption, no asterisks on required fields.
- Change a count with a Stepper, a 1 to 5 score with Rating, and the day of a log with DayStrip.

## Reflection (muhasabah)

- Evening: up to three prompts, one per screen, in ReflectionField. Each can be skipped. Progress is shown as "2 of 3", never a bar that implies falling short.
- Prompts rotate across gratitude, closeness to Allah, people, and tomorrow's intention. They are open and answerable in a sentence.
- Close with a quiet confirmation and, if the person wishes, one intention for tomorrow (Chips). Never a score or summary judgement of the day.

## Returning after a gap

The most important pattern in the product.

- After two or more quiet days, Today opens with ReturnBanner (`tone="return"`): "Welcome back. There is nothing to catch up on — begin wherever you are." with one small action (the next prayer, or a one-line reflection).
- No count of days away, no recap of what was missed, no prompt to backfill (backfilling stays available, never suggested).
- RhythmCalendar shows the quiet days in `presence-0`, identical to any resting cell.
- Cumulative stats (StatCard) never drop, so returning always feels like adding.

## Progress without pressure

- **Use:** cumulative counts (days present this season, pages read), self-set finite goals (ProgressArc), the RhythmCalendar.
- **Never use:** streaks or "longest streak", percentiles or rankings, comparisons with other users or family members, negative deltas, red, badges, levels, points, confetti, countdowns to "lose" something. (The time ahead, which a person turns on for themselves, is the one count of days left.)
- Goals are always editable and pausable from where they are shown ("Pause during travel", "Adjust for illness or menstruation" phrased privately as "Pause for a while").

## Notifications

- Off by default except prayer times, which are offered during onboarding with a clear explanation.
- Content is informational and kind: "Asr has begun." "A moment to reflect, if you'd like." Never "You haven't logged…", never sent more than once for the same prayer, never repeated to re-engage after inactivity.
- Quiet hours, per-prayer control and a single "Pause all for a week" are always one tap away in Settings.
- No numeric badges on the app icon.

## Sacred time

Jumu'ah, Ramadan, the last ten nights, Dhul Hijjah and Arafah gain a `dawn` accent: a ReturnBanner with `tone="sacred"`, the `moon` icon, and seasonal prompts. The structure of the app does not change; sacred time is an invitation, not a challenge.

## Family

- A family plan has guardians and members. Each person has a separate, private space; the MemberSwitcher moves between spaces the guardian looks after.
- **Adults** share nothing by default. They can choose to share their rhythm (not reflections) with named family members.
- **Children (under 13)** are set up by a guardian. Guardians see the child's logs; the child sees that they can ("Your parent can see your Salah log"). Children's reflections are visible to the guardian only if both agree.
- **Teenagers (13+)** can make their reflections private at any time.
- Never: family totals, sibling comparison, guardian "alerts" about missed worship. Guardians can send an encouragement (a short preset or written note), which arrives as a kind message, never as a nudge to do more.

## Child mode

When a child's space is open, the same system with these overrides: `size="lg"` buttons and `control-lg` targets; `body-lg` as the base text size; icons always labelled; terms glossed in place ("Dhuhr, the midday prayer"); one task per screen; simpler prompts ("What made you happy today?"); no StatCards or RhythmCalendar unless the guardian turns them on; no free-text sharing outside the family.

## Older adults and low vision

Nothing special to switch on: the system's defaults (16px floor, 4.5:1 contrast, 48px targets, visible labels, no time limits) are chosen for them. Large text, contrast theme and reduced motion all apply from system settings automatically.

## Accounts and sign-in

- **Short and honest.** Creating an account asks for an email and a password only; profile details come after the email is confirmed. Every auth screen says what happens next ("We'll send a 6-digit code to confirm your email").
- **One column, top-aligned**, on `canvas`, no Motif (people are working here). Title in `title-1` serif, one line of support in `body` `ink-muted`, fields, then one `lg` primary button. Secondary routes ("Already have an account? Sign in") sit at the bottom.
- **Validate on submit, not on every keystroke.** Buttons stay enabled; errors appear in place, in plain words, and focus moves to the first one. Password requirements are shown up front and tick as they are met.
- **Server errors come with a way forward** in a Notice: an email already in use offers "Sign in instead" and "Reset password".
- **Privacy in the wording.** Forgot-password and resend screens never confirm whether an email exists ("If there's an account for this email, we've sent a code").
- **Password managers and autofill** work everywhere: `autoComplete` `email`, `current-password`, `new-password`, `one-time-code`.
- **Codes and limits.** Codes last 10 minutes and a new code cancels the old one; a new one can be requested after 60 seconds, at most 5 every 15 minutes per email. Limits follow the email or account, never the network. After 5 wrong passwords, sign-in asks the person to verify it's them with an emailed code and choose a new password, rather than locking them out on a timer. Wrong and expired codes share one neutral message ("That code isn't valid or has expired"). Every limit has its own calm state that says how long to wait and offers the next useful step; none of them uses alarm language.
- **Slow first load.** If the first request takes longer than about 5 seconds, the opening screen adds the arch Loader and "Waking things up. The first open can take up to a minute." Never a spinner on a blank screen.
- **Password and devices.** Changing or resetting a password keeps this device signed in and signs out every other one; say so in one line. Signing out one listed device happens straight away with a toast (it's undone by signing in again), but "Sign out everywhere" asks first because it includes this device. Show each device's name and when it was last active; never a location, which the network often gets wrong.
- **Deleting an account** is immediate and permanent: say it on the first screen and next to the final button, offer "Sign out instead", and keep the danger colour for the last button only.

## Opening and onboarding

- **Opening (splash):** `canvas` ground, the Motif for the current hour as a hero, the name in `display` serif and the tagline. The sun or moon drifts gently while the app starts; nothing counts down. It lasts only as long as startup takes.
- **Onboarding (from 22 December 2026):** five short opening pages, one idea each, then the account, and a last step to choose one to three small things. The older plan follows. At most three screens. The first explains the promise in three short rows (private by default, no streaks or scores, made for families), with a hero Motif. Then location for prayer times and notifications, each asked in context with a plain reason. Nothing is required except a calculation method, which defaults sensibly.

## Empty, loading, offline, error

- **Empty:** EmptyState explains the space and offers one first step.
- **Loading:** Skeleton blocks matching the final layout, hushing softly; when the layout is unknown, the arch Loader with one calm line ("Preparing today"). Show either only after 400ms. Content replaces them with `mh-enter`.
- **Offline:** everything works offline; a `caption` in the SideNav footer or Settings reads "Saved on this device · will sync".
- **Errors:** a Toast with what is safe and what to do: "Couldn't sync. Your entries are safe on this device." with Retry. A failed sync loses nothing, so it uses the default tone and looks like the offline toast. Keep `danger` for a failure the person must act on now.

## Privacy surfaces

- A lock icon and "Only you can see this." under every reflection field.
- Sharing settings state the audience in words ("Yusuf and Maryam can see your rhythm. They can't see your reflections.").
- Export and delete-everything are in Settings, plainly labelled, with a kind confirmation Sheet.
- App lock (Face ID, fingerprint, passcode) is offered in onboarding.
