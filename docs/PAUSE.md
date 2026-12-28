# The pause before other apps

For someone who opens Instagram more than they want to. They choose the app; from then on a short pause comes before it, and then they choose: leave it for now, or go on. Off until someone turns it on. On Android it works; on an iPhone it is written, and waits for Apple's approval ("The iPhone", below).

## What it never does

- **Worship is never the price.** A dhikr or a verse can be offered. "Open" waits the same few seconds whatever is offered, and whether anything was said or read. Nothing of it is added to anyone's worship.
- **It counts no failures.** How often someone went on is written nowhere. How often they turned back is, on the phone, for 14 days.
- **It tells nobody.** Which apps, how long, how often: locked on this phone, never sent, not even locked, and not part of the entries. `plan.test.ts` fails when the feature imports the server's or the ledger's code.
- **It can't read other apps.** There is no accessibility service, and `plan.test.ts` fails if one is added.
- **It never stands before a call.** Calls, messages, the phone's settings and the home screen can't be chosen, and no pause comes while the phone rings or a call is on.

## What it can do, each part off until it's chosen

| | |
| --- | --- |
| **The prayer first** | While a prayer is in and not logged: "Asr is in", with "Pray first" as the large button. "I've prayed" only tells the pause; nothing is logged by it |
| **A daily limit** | For each app. Then it stays closed until tomorrow. Two minutes to finish once a day; "I need it today" opens it after a minute. Changing a limit to more time takes a minute too |
| **What for** | "What are you opening it for?", and a word after 5 or 15 minutes. The answer isn't kept |
| **Something else instead** | One thing of their own routine that is still open today |
| **Only at night** | From Isha to Fajr. Limits hold all day |
| **For a season** | Ramadan, or its last ten nights. It starts and ends by itself |
| **In the evening** | A line on Today: how long these apps were open, and how that compares. More than usual is said without a word about it |
| **It steps back** | After three calm weeks it asks once whether it's still needed, and then not for eight |

## Who does what

- **`src/features/pause` decides** what is offered, in what words (`words.ts`) and colours, and shows the phone's use. `planFrom` turns the settings into one plan.
- **`modules/pause` carries it out** in Kotlin, with the app closed. `PauseService` asks Android's own record which app is in front, every 0.7 seconds while the screen is on. `PauseActivity` draws the pause, in Kotlin because the app's own code takes a second or two to start.
- **`PauseRules.kt`** holds the two things worth testing without a phone: how long apps were open, and whether a pause comes. `./gradlew :pause:testReleaseUnitTest` after a prebuild.

If anything goes wrong (no permission, the plan can't be opened, an error), the other app simply opens.

## What Android asks

| Permission | For | Who switches it on |
| --- | --- | --- |
| Usage access (`PACKAGE_USAGE_STATS`) | Which app is open, and for how long. Not what is in it | The person, in the phone's settings |
| Display over other apps (`SYSTEM_ALERT_WINDOW`) | Opening the pause from the background | The person, in the phone's settings |
| Foreground service, special use | Noticing while Muhasabah is closed. Brings a standing notification | Nobody; explained to Google at review |

An APK installed by hand on Android 15 and later: both switches are grey until "Allow restricted settings" is pressed in the app info. The page says so.

## The iPhone

Apple puts a page of its own before the apps someone chose, with our words, colours and picture. Our code runs in four small parts beside the app, and none of them can see which apps those are: Apple gives a sealed name (a token) for each.

| Part (target) | Does |
| --- | --- |
| `MuhasabahPausePage` | What Apple's page says: the prayer, the question, a verse, or that the limit is reached |
| `MuhasabahPauseButtons` | What its two buttons do |
| `MuhasabahPauseMonitor` | Is called by Apple when a day begins, a limit is reached, or a time is over |
| `MuhasabahPauseReport` | Draws the phone's use inside our page. The figures can't leave it |

`Shared/PauseRules.swift` decides, in plain functions; `swiftc Shared/PauseRules.swift Tests/main.swift` tries them on a Mac without a phone. `PauseShields.swift` makes the phone match. `plugins/with-pause-iphone.js` writes the four targets on every prebuild.

**What is different from Android**

- Apple's page can't count seconds, breathe, or count a dhikr. "Open" asks for a second press instead.
- An app stays open for 5, 15 or 30 minutes, chosen beforehand, or on the page from iOS 26.4 on. Then the page comes back, also in the middle of using it.
- One limit for all chosen apps, each for itself: we can't name them.
- "What for", "Something else instead" and the evening's line aren't there.
- From iOS 26.5 on a button could open Muhasabah itself (`openParentalControlsApp`). Not used yet: a dhikr to count is the first thing it would be good for.

**What nobody has seen yet.** Everything that needs Apple's permission: the page before a real app, its buttons, the limit, the end of a time. On a simulated iPhone the app starts, our page shows and Apple asks its question; from there on it shows no apps to choose, and doesn't run these parts. iOS 26 is known to say "limit reached" too early at times; `reached` in the rules catches the plainest case only.

**What Apple has to grant.** See `docs/PAUSE_APPLE.md`.

## Trying it

It needs a build (`npx expo run:android`). To let it in without the phone's pages:
`adb shell appops set com.muhasabah.app GET_USAGE_STATS allow; adb shell appops set com.muhasabah.app SYSTEM_ALERT_WINDOW allow`
