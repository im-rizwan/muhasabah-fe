# Screen time

How long someone uses their phone, and help with the apps that take more of it than they want. They choose an app and one of two things: it **asks first** ("Do you want to open Instagram now?"), or it has a **time limit** and closes for the day once that is over. Nothing until they choose. On Android it does all of what is below. On an iPhone the question comes through Apple's Shortcuts app; the better way there is written and waits for Apple's approval ("The iPhone", below).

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

There are two ways, and one switch: `screenTime` of `./plugins/with-pause-iphone` in `app.json`.

### Through Shortcuts (`screenTime: false`, as it is now)

It needs no permission from Apple, and a free Apple account can sign it. The person makes an automation in Apple's Shortcuts app, once for each app: when Instagram is opened, run "Ask before an app". iOS 26 or later; on an older iPhone the feature isn't shown.

- **`App/PauseIntent.swift`** is that action. The plugin copies it into the app itself, because iOS finds actions only there. It runs in the background first. Does it ask now (`ShortcutRules.comes`)? Only then it brings Muhasabah to the front. Before iOS 26 it couldn't look first, and our own opening of Instagram would ask again, in a circle.
- **`Shortcut/PauseView.swift`** draws the page, in a window of its own over the app, there before the app's pages are. **`ShortcutShelf`** keeps the plan, locked with a key that stays on the iPhone.
- **`Shortcut/PausePresence.swift`** knows whether someone is in Muhasabah itself. iOS starts the whole app each time Instagram opens; whatever it sent then would show the server when. So on an iPhone `src/api/quiet.ts` holds every request until they are really here, whether it is on or off: the automation stays in Shortcuts when they turn it off, sign out or delete the account, and we can't delete it for them. The page asks them to. An answer on a reminder still goes out at once.

What it can't do: Instagram shows for a moment first; no figures of the phone's use and no limits, because an iPhone doesn't tell, and the page says where Apple shows them; and iOS runs the automation, so a question may fail to come. After "No, not now" the page says how to get to the home screen: an app can't send anyone there. Which address opens an app (`instagram://app`) is its maker's to change; when it doesn't open, the page asks them to go back to it. Whether the automation was ever run is all that iOS lets us know (`ran`): the page says "Now try it" until then, with what to look at when it doesn't come.

**In the build with the switch off:** `PauseModule.swift`, `Shortcut/` and `Shared/PauseRules.swift` (plain rules), and `PauseIntent.swift` in the app. No entitlement, no extension, no app group, and neither FamilyControls, ManagedSettings nor DeviceActivity is linked. `with-pause-iphone.test.js` holds it to that.

### With Apple's Screen Time (`screenTime: true`)

For later: it needs a paid account to be tried at all, and Apple's approval for a release. Then set the switch, prebuild again, and this way takes the place of the other.

Apple puts a page of its own before the apps someone chose, with our words, colours and picture. Our code runs in four small parts beside the app, and none of them can see which apps those are: Apple gives a sealed name (a token) for each.

| Part (target) | Does |
| --- | --- |
| `MuhasabahPausePage` | What Apple's page says: the prayer, the question, a verse, or that the limit is reached |
| `MuhasabahPauseButtons` | What its two buttons do |
| `MuhasabahPauseMonitor` | Is called by Apple when a day begins, a limit is reached, or a time is over |
| `MuhasabahPauseReport` | Draws the phone's use inside our page. The figures can't leave it |

`Shared/PauseRules.swift` decides, in plain functions; `swiftc Shared/PauseRules.swift Shortcut/ShortcutRules.swift Tests/main.swift` tries them on a Mac without a phone. `PauseShields.swift` makes the phone match. `plugins/with-pause-iphone.js` writes the four targets on every prebuild.

**What is different from Android**

- Apple's page can't count seconds or breathe. "Open" asks for a second press instead.
- An app stays open for 5, 15 or 30 minutes, chosen beforehand, or on the page from iOS 26.4 on. Then the page comes back, also in the middle of using it.
- One limit for all chosen apps, each for itself: we can't name them.
- The evening's line isn't there.
- From iOS 26.5 on a button could open Muhasabah itself (`openParentalControlsApp`). Not used yet.

**What nobody has seen yet.** Of the way through Shortcuts: the automation itself, which a simulated iPhone can't run. Whether iOS asks for a confirmation the first time, and how long Instagram shows before the page comes, only a real iPhone can say. Of Screen Time: everything that needs Apple's permission: the page before a real app, its buttons, the limit, the end of a time. On a simulated iPhone the app starts, our page shows and Apple asks its question; from there on it shows no apps to choose, and doesn't run these parts. iOS 26 is known to say "limit reached" too early at times; `reached` in the rules catches the plainest case only.

**What Apple has to grant.** See `docs/PAUSE_APPLE.md`.

## Trying it

It needs a build (`npx expo run:android`). To let it in without the phone's pages:
`adb shell appops set com.muhasabah.app GET_USAGE_STATS allow; adb shell appops set com.muhasabah.app SYSTEM_ALERT_WINDOW allow; adb shell cmd deviceidle whitelist +com.muhasabah.app`

As on a phone that refuses our page: `adb root; adb shell pm disable com.muhasabah.app/com.muhasabah.pause.PauseActivity`. As on one that puts us to sleep: `kill -STOP` and `kill -CONT` with the app's process.
