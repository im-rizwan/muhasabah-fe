# Reminders

When a prayer's time begins the phone says so. After each prayer it asks "Have you prayed Asr?", and in the evening about what's left of the routine. One tap on the reminder logs it; the app doesn't open. They are off until someone turns them on.

## How many: five levels

| Level | A day | What it adds |
|---|---|---|
| One or two | 2 | Good morning, and one question in the evening about all five prayers |
| A few | 6 | A question after each prayer, and the evening |
| **Steady**, for new people | 10 | When each prayer begins |
| Close | 13 to 17 | Good morning, the routine through the day, and asking once more |
| Always with you | 20 to 30 | Ten minutes before each prayer, before its time ends, coming back to what's open, good night, and what's next after an answer |

With three things in the routine; the lower number is a day when everything is answered at once. A level only sets the switches under it (`levels.ts`), and each can be changed by itself, so there is no level in what is kept. Never touched by a level: Fajr's call, a time someone chose, quiet hours, and how much a question asks.

**Things in their own lists** (a medicine, a measurement) come at the times they set, twelve a day at most, whatever the level. They come in quiet hours, on excused days and to someone who hasn't answered for a while too, and their names are hidden unless the person says otherwise (`own.ts`).

Nothing asks about what's already logged. "Not yet" brings one reminder, where it doesn't ask again by itself.

**Someone whose reminders were on before there were levels** is told once, on Today: what comes now that didn't, with "Choose how many" and "Go back to how it was" (`useReminderNews.ts`); closing it keeps them like this. Any change they make themselves counts as being told.

**Someone who stops answering hears less, one level at a time.** All of it comes for three days, then the most goes, three days later the routine, then the questions, and a kind word in the evening is left for a week. On the third day it asks once "Is this still the right number of reminders?", with "Fewer" on the reminder itself, and so at each step. The prayers go on being called unless they are switched off: a call asks nothing, and someone may count on it. Where any is on, there is no goodbye. An answer or opening the app brings all of it back.

## When a prayer begins

On or off for each prayer. Quiet hours hold back all but Fajr's, which is off until someone chooses it, because it can wake them. A call has the button that logs the prayer, and leaves the list when the question about the same prayer comes (on an iPhone at the next answer or opening, since iOS shows a reminder without waking the app). If the phone brings it late it still says what is true ("It’s time for Asr, until 5:30 PM"), and it isn't shown once the question is due.

No question is shown for a prayer whose time has ended, except the two worded for it: Fajr's after sunrise, and an Isha that began inside quiet hours.

## What a question asks

Whether someone prayed, also when ("On time", "Prayed later", or "Made up" once its time is over), and also where. When takes no extra tap. Where is a second question in the same place (`Then` in `item.ts`): the first tap has logged the prayer by then, so leaving it unanswered loses nothing, and it goes after ten minutes. Its answer is an ordinary change of that log. With "Keep it private" on, only "Done" is asked.

The question about the whole day uses the same way to go through the prayers one by one, and then the routine.

## Where to find it

Every number is at the top of `prayer-items.ts`, `day-items.ts` and `item.ts`; every word is in `words.ts`.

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
| A second question | Takes the first one's place at once | Comes as a new reminder a second later, without a sound |
| Several about one prayer | One line in the list: the newest takes its place | One group; older ones go at the next answer or opening |
| Timing | To the minute where the person allows "Alarms & reminders" for the app (off by default from Android 13); otherwise within about ten minutes in use, and up to an hour on a phone at rest. Never `USE_EXACT_ALARM`: Google keeps it for alarm clocks and calendars | To the minute |
| How far ahead | The whole plan | 60 (Apple holds 64), topped up at every answer and opening. With many a day: the next 36 whatever they are, then the prayers and the evenings of the days after |
| "Not logged meanwhile?" | Checked as each one comes | Checked when they are set again: at every log, answer and opening |

Some Android makers stop closed apps to save battery. The phone's part notes how late each reminder came; after three late ones, Settings › Reminders says so and opens the right page.

## Private by default where it matters

Settings › Reminders can hide the prayer or habit ("A moment for you"). A lock screen that hides previews shows the same words. Settings, the plan and unsent answers stay on the phone, by account, and go on signing out.

## Trying it

`npx jest src/features/reminders src/smoke/__tests__/reminders.test.tsx` covers the plan, the answers and the pages. The phone's part needs a build (`npx expo run:android` or `run:ios`); Expo Go doesn't have it. To see one come on an emulator, turn reminders on and move the clock: `adb root && adb shell "date 122215472026.00"`.

There is no web version: a page can't remind anyone while it's closed without a push server, and that server would have to know who prays when.
