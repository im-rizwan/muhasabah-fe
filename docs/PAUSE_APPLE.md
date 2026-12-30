# What to ask Apple for, before the pause can use Screen Time on an iPhone

Until then the question comes through Apple's Shortcuts app, which needs none of this (`PAUSE.md`, "The iPhone").

Read on 27 December 2026, on Apple's own pages. Nothing here has been sent or signed.

## In this order

1. **Join the Apple Developer Program** (99 US dollars a year). Without it, Apple's Screen Time parts can't even be tried on one's own iPhone.
2. **Register five names** (App IDs) and one shared folder (App Group) in "Certificates, Identifiers & Profiles". Switch on "Family Controls" for each of the five, and "App Groups" for all but the report.
3. **Try it on a real iPhone.** The development form of Family Controls comes with the paid account and needs no approval.
4. **Ask for the distribution form**, needed for TestFlight and the App Store. Only the Account Holder can ask, at developer.apple.com/contact/request/family-controls-distribution or in the "Capability Requests" tab. **One request for each of the five.**
5. When the status says "Assigned" for all five, build again and send to TestFlight.

| What | Name |
| --- | --- |
| The app | `com.muhasabah.app` |
| The page | `com.muhasabah.app.pausepage` |
| Its buttons | `com.muhasabah.app.pausebuttons` |
| The watch over the day | `com.muhasabah.app.pausemonitor` |
| The phone's use | `com.muhasabah.app.pausereport` |
| The shared folder (App Group) | `group.com.muhasabah.app` |

## What the requests can say, in plain and true words

> Muhasabah is an app for Muslims to keep up their prayers and habits. People can choose apps that take more of their day than they'd like. Before one of those opens, a page asks whether they want to open it now, and reminds them when a prayer is due. They can set themselves a daily limit. It is for the person's own iPhone only (individual authorization), off until they turn it on, and they can go on at any time. The choice of apps and the use of the phone never leave the device, and we don't receive either.

For each part, one more line: what it does, as in the table of `docs/PAUSE.md`.

## What else is needed before a release

- **The Privacy Policy** needs a line: with your permission, Apple shows you how long you use your iPhone, inside the app; Muhasabah can't read it, and doesn't learn which apps you chose.
- **The app's privacy labels**: nothing more is collected.
- A few weeks on real iPhones, on more than one version of iOS.
