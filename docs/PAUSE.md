# Screen time

How long someone uses their phone, and help with the apps that take more of it than they want. They choose an app and one of two things: it **asks first** ("Do you want to open Instagram now?"), or it has a **time limit** and closes for the day once that is over. Nothing until they choose. On Android it does all of what is below. The iPhone's part does the same with Apple's own Screen Time. It is written and switched off until Apple approves it ("The iPhone", below).

Its name stands in one place: `FEATURE` in `src/features/pause/words.ts`. In the code it is still called pause, as it was in 1.2.

## What it never does

- **Worship is never the price.** A dhikr or a verse can stand on the question page. "Yes, open it" waits the same five seconds whatever is there. Nothing of it is added to anyone's worship.
- **It counts no failures.** How often someone went on is written nowhere. How often they decided not to is, on the phone, for 14 days.
- **It tells nobody.** Which apps, how long, how often: locked on this phone, never sent, not even locked, and not part of the entries. `plan.test.ts` fails when the feature imports the server's or the ledger's code. Nor can the server tell from the timing: on Android nothing of the app that sends runs for a question, and on an iPhone requests wait (`src/api/quiet.ts`).
- **It leaves with the person.** Signing out, deleting the account and erasing everything clear the choices (`services/personal.ts`) and the phone's own part (`whenForgotten`, `useNoPauseSignedOut`).
- **It can't read other apps.** There is no accessibility service, and `plan.test.ts` fails if one is added.
- **It never stands before a call.** Calls, messages, the phone's settings and the home screen can't be chosen, and nothing comes while the phone rings or a call is on.
- **It never makes anyone wait to change their mind.** Turning off a limit, or all of it, is one press.
- **It never says that it works when it doesn't** (`health.ts`): see "Whether it works".

## What it does

| | |
| --- | --- |
| **The phone's use** | Today first, and the seven days before to press on. "Your usual day" is the average of whole days and is named as one. From Android's own record, and not kept |
| **Ask me first** | A page before the app: what is chosen on the question page (a breathing circle, a dhikr, a verse, their own words), the question, "No, not now" and, after five seconds, "Yes, open it". Back within ten minutes, it doesn't ask again |
| **Limit my time** | 15 minutes to 2 hours a day. It opens without a question until then, says so 5 minutes before, and closes for the day. "10 more minutes" as often as they like; "Change or turn off this limit" leads to that app |
| **The prayer first** | While a prayer is in and not logged, the question page says so, with "Pray first" as the large button. "I've prayed" only tells that page; nothing is logged by it |
| **On Today** | Its own place, below what there is to do: how long so far today and the days before it on Android, whether the apps ask first on an iPhone, and before it is set up only what it can do. Weighed against nothing, asked for nothing, and it can be taken off (`line`). The website says that it is in the phone app |

## Whether it works

Whoever chose an app must never read "Asks you first" when nobody asks. A phone can stand in the way in three places, and only one of them can be read beforehand.

1. **A switch is off.** "Display over other apps" can be read. The app's row says "Doesn't work yet".
2. **The phone puts us to sleep, or stops us.** Many makers do so seconds after someone leaves the app, with the standing notification still there (seen reported for OPPO's system, which OnePlus and realme share). So we ask for Android's own exemption (`REQUEST_IGNORE_BATTERY_OPTIMIZATIONS`), and name the maker's own switches, which can't be read (`makerSteps`). `PauseService` notices the gap between two looks, and whether an app of theirs was opened in it (`noteMissed`); then the page says "Chrome opened without us", until our page has stood in front of an app again. An alarm looks every 15 minutes whether it still runs.
3. **The phone refuses to bring our page to the front.** Android allows it to an app with "Display over other apps"; some makers add a rule of their own, silently. This is what 1.2.0 most likely met on a OnePlus 13, and it never checked. Now `PauseService.ask` looks a second later whether the page is there, and if not, lays the same page over the app (`PauseCover`), which that switch allows by itself. From then on it does so at once.

"Is it working?", at the foot of the page, shows all of it with the last openings and what was done at each, for one picture that says what is wrong. The openings are in memory only.

## Who does what

- **`src/features/pause` decides** what is shown, in what words (`words.ts`) and colours, and shows the phone's use. `planFrom` turns the settings into one plan.
- **`modules/pause` carries it out** in Kotlin, with the app closed. `PauseService` asks Android's own record which app is in front, every 0.7 seconds while the screen is on. `PausePage` draws the page, in Kotlin because the app's own code takes a second or two to start; `PauseActivity` is what it usually stands in, and `PauseCover` where the phone doesn't let that come.
- **`PauseRules.kt`** holds what is worth testing without a phone: how long apps were open, whether a page comes, and what was missed. `./gradlew :pause:testReleaseUnitTest` after a prebuild.

If anything goes wrong (no permission, the plan can't be opened, an error), the other app simply opens.

## What Android asks

| Permission | For | Who switches it on |
| --- | --- | --- |
| Usage access (`PACKAGE_USAGE_STATS`) | Which app is open, and for how long. Not what is in it | The person, in the phone's settings |
| Display over other apps (`SYSTEM_ALERT_WINDOW`) | Bringing the page before an app, or laying it over the app | The person, in the phone's settings |
| Not to be put to sleep (`REQUEST_IGNORE_BATTERY_OPTIMIZATIONS`) | Noticing an opening at all, on most makers' phones. Google Play wants a reason for it at review: the feature can't work without | The person, in Android's own question |
| Foreground service, special use | Noticing while Muhasabah is closed. Brings a standing notification | Nobody; explained to Google at review |

An APK installed by hand on Android 15 and later: both switches are grey until "Allow restricted settings" is pressed in the app info. The page says so.

## The iPhone

The same three steps as on Android: one yes, choose the apps, and for each app "Ask me first" or "Limit my time". It uses Apple's own Screen Time, which an app may only use once Apple approved it. So there is one switch: `screenTime` of `./plugins/with-pause-iphone` in `app.json`, and `IPHONE_HAS_IT` in `words.ts`, which the website's words go by. A test holds the two together.

- **Off, as it is now:** no entitlement, no extension, no app group, and neither FamilyControls, ManagedSettings nor DeviceActivity is linked (`with-pause-iphone.test.js` holds it to that). TestFlight takes the build. The iPhone app doesn't show the feature.
- **On:** needs Apple's yes for the app and each of its four parts (`docs/PAUSE_APPLE.md`), or, on one's own iPhone through Xcode, only a paid account. Set both switches, prebuild again.

### How it works

Apple puts a page of its own before the apps someone chose, with our words, colours and picture. Our code runs in four small parts beside the app. None of them can see which apps those are: Apple gives a sealed name (a token) for each, and that is the app's id in the settings. Apple draws its real name and picture in our list (`ChosenLabel`).

| Part (target) | Does |
| --- | --- |
| `MuhasabahPausePage` | What Apple's page says: the question, the prayer first, or that the time for today is over |
| `MuhasabahPauseButtons` | What its buttons do |
| `MuhasabahPauseMonitor` | Is called by Apple when a day begins, a limit is reached, or a time is over |
| `MuhasabahPauseReport` | Draws how long the phone was used, inside our page. The figures can't leave it |

`Shared/PauseRules.swift` decides, in plain functions; `swiftc Shared/PauseRules.swift Shortcut/ShortcutRules.swift Tests/main.swift` tries them on a Mac without a phone. `PauseShields.swift` makes the phone match. `plugins/with-pause-iphone.js` writes the four targets on every prebuild.

If the plan can't be read, everything is opened. If iOS gives a button a name that nobody chose, which others report, everything that is closed opens, so that nobody is locked out.

### What Apple decides differently

| On Android | On an iPhone |
| --- | --- |
| Our own page: a breathing circle, five seconds before "Yes, open it" | Apple's page: a picture, a title, a line and two buttons. Nothing moves or counts, so "Open" is pressed twice, or a time is chosen from a menu (iOS 26.4) |
| Asks again 10 minutes after someone left the app | Nobody tells us when an app is left. It stays open for 15 minutes, or for 5, 15 or 30 from the menu, and then asks again, also in the middle of using it |
| "I've prayed" on the page | In the menu, from iOS 26.4. Before that, logging the prayer in Muhasabah does it |
| "Change or turn off this limit" on the page | From iOS 26.5, when a button may open Muhasabah. Before that, in Muhasabah itself |
| "10 more minutes" of use | 10 minutes by the clock |
| Seven days to press on, and our own drawing | Today, yesterday and the usual day, drawn by Apple's part. We can show the figures and never read them |
| The time on the phone in the evening, on Today | Only how often they decided not to open an app |
| "5 minutes left" names the app | It can't be named, and comes only with notifications on |
| A list of every app, with its time | Apple's own list to choose from, without times. Up to 50 at once |

**Older iPhones.** All of it is there from iOS 16.4 on, the oldest the app runs on. Before iOS 17.4 a limit counts from the moment it is set, not from midnight, and begins anew when another limit is changed. iOS 26.0 to 26.4 is reported to say "limit reached" too early at times; Apple is said to have mended it in 26.5. `reached` in the rules catches only the plainest case.

### Those who used Shortcuts

From 1.2 to 1.4 the question came through an automation that the person made in Apple's Shortcuts app. Nobody is led there any more. Whoever made one keeps it: `App/PauseIntent.swift`, `Shortcut/` and `Older.tsx` are only for them.

- **With the switch off** the app goes on showing them Screen time, with "Turn it off". Everyone else doesn't see it.
- **With it on** the page tells them to choose their apps once, in Apple's list. Until they do, the automation goes on asking; from the first app they choose, it asks nothing (`goesOn` in `shortcut.ts`), or two pages would come. Then the page asks them to delete the automation, because only they can.
- Until it is deleted, iOS starts the whole app each time that app opens. So `src/api/quiet.ts` still holds every request until someone is really in Muhasabah, whether it is on or off, signed in or out. The action has to stay in the app for as long as such automations may exist: without it, Shortcuts would show an error each time.

### What only a real iPhone can show

Everything that needs Apple's yes: its page before a real app, the buttons, a limit, the end of a time, the names in our list and the figures. On a simulated iPhone the app starts, our pages show and Apple asks its question; there it knows no apps and doesn't run these parts.

## Trying it

It needs a build (`npx expo run:android`). To let it in without the phone's pages:
`adb shell appops set com.muhasabah.app GET_USAGE_STATS allow; adb shell appops set com.muhasabah.app SYSTEM_ALERT_WINDOW allow; adb shell cmd deviceidle whitelist +com.muhasabah.app`

As on a phone that refuses our page: `adb root; adb shell pm disable com.muhasabah.app/com.muhasabah.pause.PauseActivity`. As on one that puts us to sleep: `kill -STOP` and `kill -CONT` with the app's process.
