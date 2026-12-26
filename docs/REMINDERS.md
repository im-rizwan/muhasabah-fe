# Reminders

When a prayer's time begins the phone says so. After each prayer it asks "Have you prayed Asr?", and in the evening about what's left of the routine. One tap on the reminder logs it; the app doesn't open. They are off until someone turns them on.

## The number

About ten a day: one when each prayer begins, one after it, one in the evening. Nothing asks about what's already logged. Four things come on top, and only because the person chose them: Fajr at the start of its time, one second asking after "Not yet", a habit they gave a time of its own, and things in their own lists (a medicine, a measurement) at the times they set, twelve a day at most. Those also come in quiet hours, on excused days and to someone who hasn't answered for a while, and their names are hidden unless the person says otherwise (`own.ts`).

Someone who stops answering hears less, not more: everything for the first two days, only a kind word in the evening until day nine, one goodbye on day ten, then nothing until they open the app or answer. The prayers go on being called unless they are switched off: a call asks nothing, and someone may count on it. Where any is on, there is no goodbye.

## When a prayer begins

On or off for each prayer. Quiet hours hold back all but Fajr's, which is off until someone chooses it, because it can wake them. A call has the button that logs the prayer, and leaves the list when the question about the same prayer comes (on an iPhone at the next answer or opening, since iOS shows a reminder without waking the app). If the phone brings it late it still says what is true ("It’s time for Asr, until 5:30 PM"), and it isn't shown once the question is due.

No question is shown for a prayer whose time has ended, except the two worded for it: Fajr's after sunrise, and an Isha that began inside quiet hours.

Every number is at the top of `src/features/reminders/plan.ts`; every word is in `words.ts`.

## Who does what

- **`src/features/reminders` decides.** `makePlan` turns the prayer times, the routine, the logs and the settings into a list for the next 21 days: when, in what words, with which buttons, and what an answer means. Plain functions, no phone involved.
- **`modules/reminders` carries it out**, in Kotlin and Swift, with the app closed. It shows what is due and writes down what is pressed. It holds no rule about worship and no words.
- **The server isn't involved.** It never learns that someone was reminded, and reminders work offline.

The app plans again whenever a log, the routine, the times or a setting changes (`ReminderSync`), and after every answer.

## An answer

1. A button is pressed. The phone's part writes the answer to disk, then shows "Asr logged" with Undo (Android) or takes the reminder away (iPhone).
2. The phone gives the app's code a few seconds without a screen: `background.ts`, then `send.ts`. An iPhone allows about 30, so there `index.ts` holds the screens back until the answer is sent or someone opens the app.
3. `takeAnswers` puts it in the outbox, the same queue every other log uses, and only then does the phone let go of it.
4. The outbox sends it, now or whenever there's a connection.

So an answer survives the app being stopped at any point. It is never logged twice (each has an id), and never replaces a log made another way: prayers are logged `blind`, habits with `raise` ([ARCHITECTURE.md](ARCHITECTURE.md), Saving).

## The two phones

| | Android | iPhone |
|---|---|---|
| Buttons | On the reminder as it appears | After pressing and holding it, or pulling it down |
| After a press | "Asr logged", with Undo for 8 seconds | The reminder goes; undo it in the app |
| Timing | To the minute where the person allows "Alarms & reminders" for the app (off by default from Android 13); otherwise within about ten minutes in use, and up to an hour on a phone at rest. Never `USE_EXACT_ALARM`: Google keeps it for alarm clocks and calendars | To the minute |
| How far ahead | The whole plan | The next 60 (Apple holds 64), topped up at every answer and opening |
| "Not logged meanwhile?" | Checked as each one comes | Checked when they are set again: at every log, answer and opening |

Some Android makers stop closed apps to save battery. The phone's part notes how late each reminder came; after three late ones, Settings › Reminders says so and opens the right page.

## Private by default where it matters

Settings › Reminders can hide the prayer or habit ("A moment for you"). A lock screen that hides previews shows the same words. Settings, the plan and unsent answers stay on the phone, by account, and go on signing out.

## Trying it

`npx jest src/features/reminders src/smoke/__tests__/reminders.test.tsx` covers the plan, the answers and the pages. The phone's part needs a build (`npx expo run:android` or `run:ios`); Expo Go doesn't have it. To see one come on an emulator, turn reminders on and move the clock: `adb root && adb shell "date 122215472026.00"`.

There is no web version: a page can't remind anyone while it's closed without a push server, and that server would have to know who prays when.
