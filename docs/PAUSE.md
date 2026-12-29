# The pause before other apps

For someone who opens Instagram more than they want to. They choose the app; from then on a short pause comes before it, and then they choose: leave it for now, or go on. Off until someone turns it on. On Android it does all of what is below. On an iPhone it comes through Apple's Shortcuts app, and does less; the better way there is written and waits for Apple's approval ("The iPhone", below).

## What it never does

- **Worship is never the price.** A dhikr or a verse can be offered. "Open" waits the same few seconds whatever is offered, and whether anything was said or read. Nothing of it is added to anyone's worship.
- **It counts no failures.** How often someone went on is written nowhere. How often they turned back is, on the phone, for 14 days.
- **It tells nobody.** Which apps, how long, how often: locked on this phone, never sent, not even locked, and not part of the entries. `plan.test.ts` fails when the feature imports the server's or the ledger's code. Nor can the server tell from the timing: on Android nothing of the app that sends runs for a pause, and on an iPhone requests wait (`src/api/quiet.ts`).
- **It leaves with the person.** Signing out, deleting the account and erasing everything clear the choices (`services/personal.ts`) and the phone's own part (`whenForgotten`, `useNoPauseSignedOut`).
- **It can't read other apps.** There is no accessibility service, and `plan.test.ts` fails if one is added.
- **It never stands before a call.** Calls, messages, the phone's settings and the home screen can't be chosen, and no pause comes while the phone rings or a call is on.

## What it can do, each part off until it's chosen

| | |
| --- | --- |
| **The prayer first** | While a prayer is in and not logged: "Asr is in", with "Pray first" as the large button. "I've prayed" only tells the pause; nothing is logged by it |
| **How long the phone is used** | Today, on a usual day, and the apps that take most of it, from Android's own record. Shown before anything is chosen, and not kept. For an app that takes half an hour a day or more it suggests a pause, or a limit of about a third less |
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

There are two ways, and one switch: `screenTime` of `./plugins/with-pause-iphone` in `app.json`.

### Through Shortcuts (`screenTime: false`, as it is now)

It needs no permission from Apple, and a free Apple account can sign it. The person makes an automation in Apple's Shortcuts app, once for each app: when Instagram is opened, run "Pause before an app". iOS 26 or later; on an older iPhone the feature isn't shown.

- **`App/PauseIntent.swift`** is that action. The plugin copies it into the app itself, because iOS finds actions only there. It runs in the background first. Is there a pause now (`ShortcutRules.comes`)? Only then it brings Muhasabah to the front. Before iOS 26 it couldn't look first, and our own opening of Instagram would ask again, in a circle.
- **`Shortcut/PauseView.swift`** draws the page, in a window of its own over the app, there before the app's pages are. **`ShortcutShelf`** keeps the plan, locked with a key that stays on the iPhone.
- **`Shortcut/PausePresence.swift`** knows whether someone is in Muhasabah itself. iOS starts the whole app each time Instagram opens; whatever it sent then would show the server when. So on an iPhone `src/api/quiet.ts` holds every request until they are really here, whatever the pause says: the automation stays in Shortcuts when they switch the pause off, sign out or delete the account, and we can't delete it for them. The page asks them to. An answer on a reminder still goes out at once.

What it can't do, and the page says so: Instagram shows for a moment first; no figures of the phone's use and no daily limits, because an iPhone doesn't tell; and iOS runs the automation, so a pause may fail to come. "Leave it for now" ends in Muhasabah: an app can't send anyone to the home screen. "What for", "Something else instead" and the evening's line aren't there. Which address opens an app (`instagram://app`) is its maker's to change; when it doesn't open, the page asks them to go back to it.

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

- Apple's page can't count seconds, breathe, or count a dhikr. "Open" asks for a second press instead.
- An app stays open for 5, 15 or 30 minutes, chosen beforehand, or on the page from iOS 26.4 on. Then the page comes back, also in the middle of using it.
- One limit for all chosen apps, each for itself: we can't name them.
- "What for", "Something else instead" and the evening's line aren't there.
- From iOS 26.5 on a button could open Muhasabah itself (`openParentalControlsApp`). Not used yet: a dhikr to count is the first thing it would be good for.

**What nobody has seen yet.** Of the way through Shortcuts: the automation itself, which a simulated iPhone can't run. Whether iOS asks for a confirmation the first time, and how long Instagram shows before the page comes, only a real iPhone can say. Of Screen Time: everything that needs Apple's permission: the page before a real app, its buttons, the limit, the end of a time. On a simulated iPhone the app starts, our page shows and Apple asks its question; from there on it shows no apps to choose, and doesn't run these parts. iOS 26 is known to say "limit reached" too early at times; `reached` in the rules catches the plainest case only.

**What Apple has to grant.** See `docs/PAUSE_APPLE.md`.

## Trying it

It needs a build (`npx expo run:android`). To let it in without the phone's pages:
`adb shell appops set com.muhasabah.app GET_USAGE_STATS allow; adb shell appops set com.muhasabah.app SYSTEM_ALERT_WINDOW allow`
