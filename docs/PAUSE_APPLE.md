# What to ask Apple for, so that Screen time works on an iPhone

The same as the list Rizwan has. `with-pause-iphone.test.js` holds the names to what the build asks for.

Checked on 31 December 2026 against Apple's own pages. Nothing here has been sent, signed or registered. It replaces the list of 27 December.

## Who can ask

Only the **Account Holder** of the Apple developer team can send these requests. Apple says so for teams that are enrolled as an organization. The TestFlight app comes from **Sanad Technologies LLC**, so it's the Account Holder of that team, on the team's own account.

## Check this first

In App Store Connect, open the app, then App Information, and read **Bundle ID**. The list below is right if it says `com.muhasabah.app`. If it says something else, put that in place of `com.muhasabah.app` in every line, and tell Claude, because the app's code has the same names in it.

## The five names, and one shared folder

| Number | What it is | App ID |
| --- | --- | --- |
| 1 | The app | `com.muhasabah.app` |
| 2 | The page before an app (Shield Configuration) | `com.muhasabah.app.pausepage` |
| 3 | Its buttons (Shield Action) | `com.muhasabah.app.pausebuttons` |
| 4 | The daily limit (Device Activity Monitor) | `com.muhasabah.app.pausemonitor` |
| 5 | The time on the phone (Device Activity Report) | `com.muhasabah.app.pausereport` |

The shared folder is an App Group: `group.com.muhasabah.app`

## Steps

1. Open Certificates, Identifiers & Profiles on developer.apple.com, then Identifiers.
2. Number 1 is most likely there already. Register numbers 2 to 5 with +, as App IDs of the type App, with exactly these names ("Explicit").
3. Register the App Group with + too.
4. Open each of the five and switch on **Family Controls (Development)**. For numbers 1 to 4, switch on **App Groups** as well and choose the group above.
5. In each of the five, open the tab **Capability Requests**, find **Family Controls (Distribution)**, press **Request**, and paste the text for that number from below.
6. The same tab shows the answer later. When all five say **Assigned**, tell Claude.

Apple names no time for its answer. The form itself opens only after signing in, so its exact questions couldn't be read beforehand. If it asks something that isn't answered here, send the question to Claude.

## The texts to paste

### 1. The app, `com.muhasabah.app`

> Muhasabah is a daily companion for Muslims: prayer times, a prayer log, Quran reading and habits. We ask for Family Controls for one optional feature, called Screen time. An adult uses it for themselves, on their own iPhone (individual authorization). We don't use it for children or to manage anyone else's device.
>
> The person chooses apps with Apple's FamilyActivityPicker, and one of two things for each. "Ask me first" shows a shield that asks if they want to open the app now, and tells them when a prayer is due. "Limit my time" closes the app for the rest of the day once the time they chose is used up. From the shield they can always open the app, or take 10 more minutes. They can turn everything off in Muhasabah at any time.
>
> We also show them how long they use their iPhone, with a Device Activity report that is drawn on the device.
>
> The feature is off until they turn it on. Their choices, the tokens and the usage stay on the device. We don't receive them, and we don't use them for advertising, analytics or anything else. Muhasabah never learns which apps they chose.
>
> We use the ManagedSettings and DeviceActivity frameworks with four extensions: Shield Configuration, Shield Action, Device Activity Monitor and Device Activity Report. We send the same request for each.

### 2. The page, `com.muhasabah.app.pausepage`

> This is the Shield Configuration extension of Muhasabah (com.muhasabah.app). It sets the words and colors of the shield before an app that the person chose for themselves: a question if they want to open it now, a note when a prayer is due, or that the daily time they set is used up. It works with individual authorization only. It reads the person's own choices from an App Group on the device, and sends nothing anywhere.

### 3. Its buttons, `com.muhasabah.app.pausebuttons`

> This is the Shield Action extension of Muhasabah (com.muhasabah.app). It handles the buttons on the shield before an app that the person chose for themselves. They can leave the app closed, open it for a while, or take 10 more minutes after their own daily limit. It works with individual authorization only. It writes the answer to an App Group on the device, and sends nothing anywhere.

### 4. The daily limit, `com.muhasabah.app.pausemonitor`

> This is the Device Activity Monitor extension of Muhasabah (com.muhasabah.app). It is called when the daily time that the person set for an app is used up, when a time they opened an app for is over, and when a new day begins. It then sets or removes the shield. It works with individual authorization only, and sends nothing anywhere.

### 5. The time on the phone, `com.muhasabah.app.pausereport`

> This is the Device Activity Report extension of Muhasabah (com.muhasabah.app). It draws, inside the app, how long the person used their own iPhone and which apps they used most, so that they can decide what to limit. The figures and the names of the apps stay inside this extension. The app can't read them, and nothing is sent anywhere. It works with individual authorization only.

## What works before Apple answers

- With the development form, which needs no approval, the feature can be tried on an iPhone that is connected to a Mac with Xcode, signed with the team's account.
- TestFlight and the App Store need the approval, for all five.
- Until then, versions for TestFlight are built with this feature switched off.

## Still needed before a release

- **Privacy Policy:** a line that Apple shows people their own time in the app, that Muhasabah can't read it, and that it doesn't learn which apps they chose.
- **Privacy labels in App Store Connect:** nothing more is collected, so they stay as they are.

## Apple's pages behind this

- https://developer.apple.com/documentation/xcode/configuring-family-controls
- https://developer.apple.com/documentation/familycontrols/requesting-the-family-controls-entitlement
- https://developer.apple.com/help/account/capabilities/capability-requests/

## When all five say "Assigned"

1. In `app.json`, set `screenTime` to `true`; in `src/features/pause/words.ts`, set `IPHONE_HAS_IT` to `true`.
2. Prebuild again, and check that Xcode signs the app and its four parts with profiles that hold Family Controls.
3. Publish the website with it, so that it no longer says that the iPhone doesn't have this.
