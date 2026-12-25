# The pause before other apps

For someone who opens Instagram more than they want to. They choose the app; from then on a short pause comes before it, and then they choose: leave it for now, or go on. Off until someone turns it on, Android only for now.

## What it never does

- **Worship is never the price.** A dhikr or a verse can be offered. "Open" waits the same few seconds whatever is offered, and whether anything was said or read. Nothing of it is added to anyone's worship.
- **It counts no failures.** How often someone went on is written nowhere. How often they turned back is, on the phone, for 14 days.
- **It tells nobody.** Which apps, how long, how often: locked on this phone, never sent, not even locked, and not part of the entries. `plan.test.ts` fails when the feature imports the server's or the ledger's code.
- **It can't read other apps.** There is no accessibility service, and `plan.test.ts` fails if one is added.
- **It never stands before a call.** Calls, messages, the phone's settings and the home screen can't be chosen, and no pause comes while the phone rings or a call is on.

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

Not built. Apple's Screen Time interfaces can put a page of ours before an app, with our words and two buttons. They need a paid developer account and Apple's approval for the app and each of its extensions.

## Trying it

It needs a build (`npx expo run:android`). To let it in without the phone's pages:
`adb shell appops set com.muhasabah.app GET_USAGE_STATS allow; adb shell appops set com.muhasabah.app SYSTEM_ALERT_WINDOW allow`
