# Test plan: the release APK on a phone, with Claude Code and a mobile MCP server

A script for a Claude Code session that has a mobile MCP server (one that can list what's on screen, tap, type, swipe, press Back and take screenshots on an Android device) and a shell with `adb`. It walks every route and main flow of the release build against the live backend, says what should happen at each step, and what to send back when something doesn't.

Paste this file into the session, or say: "Follow docs/MOBILE_MCP_TEST_PLAN.md step by step. Take a screenshot at every step marked 📸. Stop and report at the first failure in a section, then go on to the next section."

## How to find things on screen

- React Native's `accessibilityLabel` is the element's **content-desc**; visible words are its **text**. Ask the MCP server for the elements on screen and tap by label or text, not by coordinates, wherever you can. The labels below are the app's own, copied from the code.
- Buttons whose label carries a state read like `Dhuhr: Log when ready` (the circle) and `Dhuhr, 13:05, Log when ready` (the row). Match the start (`Dhuhr:`), since the time and state change.
- Sheets slide up from the bottom; close one with Back or by finishing it. The tab bar (`Today`, `Plan`, `Worship`, `Rhythm`, in a group labelled `Main`, with the button `Quick` beside it) hides in focused screens such as Settings.
- After every tap that saves, a toast shows at the bottom for a few seconds: read it before it goes.
- Times show as AM and PM everywhere, whatever the phone's own clock is set to.

## Before you start

0. **Use a throwaway test account, never your own.** This plan logs test prayers, changes the city, prayer times and lists, and ends by deleting the account. If the app is already signed in to your own account: open the Profile button → **Connection** and check it says **Everything is synced** (if it shows entries waiting, wait, or tap **Check again**, until it does), then go back → **Account** → **Sign out of this phone** → **Sign out**. Never run sections C to L while signed in to your own account. If A1 doesn't show **Welcome**, stop and ask the person before going on.
1. The release APK is installed ([RELEASE_ANDROID.md](RELEASE_ANDROID.md) § 5), the phone is unlocked, `adb devices` lists it, and Wi-Fi is on.
2. Note the build:

   ```sh
   adb shell dumpsys package com.muhasabah.app | grep -E "versionName|versionCode|firstInstallTime|lastUpdateTime"
   ```

3. Start a log capture for the whole run, in the background:

   ```sh
   adb logcat -c && adb logcat '*:S' ReactNative:V ReactNativeJS:V AndroidRuntime:E > /tmp/muhasabah-run.log &
   ```

4. Have an email inbox you can read for the sign-up code. Use a fresh address for this run, e.g. Gmail's plus form `yourname+muhasabahdemo1@gmail.com` (the code goes to your normal inbox). Claude cannot read the code itself: when step A4 needs it, ask the person and wait.
5. Is the server asleep? `curl -s -o /dev/null -w "%{http_code} %{time_total}s\n" https://muhasabah-api.onrender.com/api/v1/health`. Over 10 seconds means it was asleep (and is now awake). Section J tests the cold start on purpose.

Result codes for the report: **PASS**, **FAIL** (with what you saw), **BLOCKED** (couldn't get there), **SKIP** (with why).

---

## A. First open, sign up, verify, onboarding

| # | Do | Expect |
| --- | --- | --- |
| A1 📸 | Launch the app (`adb shell am start -n com.muhasabah.app/.MainActivity`) | Cream splash with the arch, then the Opening screen (content-desc `Muhasabah, in Arabic`), then **Welcome**: "A quiet place to return to yourself", "Mercy, not streaks", buttons **Create account** and **I already have an account**. If the server was asleep, "Waking things up · This can take up to a minute." may show first. No red error screen. |
| A2 | Tap **Create account** | **Create your account**, "Step 1 of 3", fields **Email** (hint `you@example.com`) and **Password**. No line about Terms or a Privacy Policy while neither page exists |
| A3 📸 | Type the fresh address and a password of 8+ characters; tap **Create account** | Button reads "Creating your account", then **Check your email**, "Step 2 of 3", "We sent a 6‑digit code to <address>." |
| A4 | Ask the person for the 6-digit code from their inbox. Type it in **Code from your email**; tap **Confirm email** | **Email confirmed** with **Continue**. (Wrong code: a calm error under the field, nothing else changes. **Send a new code** shows "New code sent".) |
| A5 | **Continue** | **A little about you**, "Step 3 of 3", fields **What should we call you?** and **Your age (optional)** |
| A6 | Type a name (e.g. `Aisha`), leave age empty, **Continue** | **Where are you based?** with **Use my current location**, **City**, **Country** |
| A7 📸 | Tap **Use my current location**; allow location once in the system dialog (choose "Approximate" if offered) | "Location found" with the city and country filled. If refused instead: "Location is off for Muhasabah" and the fields stay usable. |
| A8 | **Continue** | **How should we set your prayer times?**, segmented **Calculate for me** / **I’ll enter them**, a card "Today in <city>" with Fajr, Dhuhr, Asr, Maghrib, Isha times (content-desc like `Fajr 5:38`), and **Calculation method** choices |
| A9 📸 | Keep **Calculate for me**, tap **Continue**, then **Skip for now** | **Today**: "Good morning/afternoon/evening, Aisha", the five prayers with circles, "Quran", the tabs **Routine**, **Tasks** and **Goals**, "Screen time" (Android, or an iPhone that can have it) and "Log something". Tab bar at the bottom. |

## B. Sign out and sign in

| # | Do | Expect |
| --- | --- | --- |
| B1 | Tap the top-right button `Your profile and settings` | **Settings** (header `Settings`), rows **Profile**, **Account** ("Email, password and devices"), **Prayer times**, **Places you pray**, **Your lists** ("Dhikr, fasts, food and more"), **Connection** |
| B2 | **Account** | **Sign-in and security**: Change email, Change password, Signed-in devices, **Sign out of this phone** ("tablet" on a tablet), **Delete account** |
| B3 | **Signed-in devices** | This phone listed. Back. |
| B4 | "Sign out of this phone", confirm **Sign out** | **Welcome back** / sign-in screen |
| B5 📸 | Type the email and password, **Sign in** | Button reads "Signing in", then Today with the same name. Nothing logged before is lost. |
| B6 | (Optional) Sign out again and use **Send me a code** instead of the password | A code arrives by email; **Enter the code** signs in |

## C. Today

| # | Do | Expect |
| --- | --- | --- |
| C1 📸 | Look at Today | Greeting with the name, today's date, an arc, five rows `Fajr, <time>, <state>` … `Isha, …` (on Friday Dhuhr reads `Jumu’ah`). Prayers not yet due show a small dot (read out as "Upcoming"); the one whose time it is says "Now, until …". |
| C2 | Tap the circle of the latest prayer that isn't Upcoming (e.g. `Fajr: Log when ready`, or `Dhuhr: Now, until 15:42`; circles of prayers not yet due say Upcoming and can't be tapped). C3 to C7 use that same prayer; the steps below say Fajr | Toast "Fajr logged as prayed" with **Undo**; the circle becomes `Fajr: Prayed` |
| C3 | Tap **Undo** in the toast | Fajr goes back to `Log when ready` |
| C4 | Tap the circle again, then the **row** `Fajr, …` | A details sheet: **How it went** (Prayed, Prayed later, Made up, Not prayed), a place (Home, Masjid, Work…), **How present you felt, 1 to 5**, a note ("Anything you want to remember"), **Done** |
| C5 📸 | Choose **Masjid**, presence 4, type a note, **Done** | Toast; the row shows the new state. Reopening the row shows Masjid, 4 and the note. |
| C6 | Reopen, choose **Not prayed** | Place and presence disappear; a line "Make it up when you can"… **Done** |
| C7 | Reopen, **Clear this log** | Toast "Fajr cleared" with Undo; circle back to Log when ready |
| C8 | In the row sheet, **Add a place**, type `Office`, save | "It joins … your list of places to pray"; Office is chosen; **Done** sends it |
| C9 | Tap **Log something**, then a tile; do so for each (Back to Today after each): **Quran**, **Dhikr**, **Fast**, **Giving**, **Study**, **Move**, **Sleep** | Each opens its own section (Worship or Growth) with its log sheet already open; Dhikr opens on the counter. Once something is logged, "Logged today" lists it, one press away (e.g. "Al-Kahf · 10 verses read") and the row opens its section |
| C9b | **Log something** again | Under the tiles: Another prayer, Food, Fitrah, How a skill is going, Something in my lists; and **Plan** (A task, Hold an intention) |
| C9c | **Task**, beside the name over the bar | The new task's sheet; once added, it is there under **Tasks** |
| C9d | "More ways to use the bar" › **Yesterday** | The page says "Yesterday" with its date and "Back to today"; its prayers, routine and tasks are that day's, and a tick goes to it. No Goals, no Screen time, no **Task** |
| C10 | Tab **Goals** › **Hold an intention** | The Hold sheet opens over Today (section F) |

## D. Worship (tab **Worship**; section tabs Salah, Quran, Dhikr, Fasts, Giving)

| # | Do | Expect |
| --- | --- | --- |
| D1 📸 | Tab **Worship** | Title **Worship**, section tabs, **Salah** open: the day's five prayers like Today, a **Day** picker, "Other prayers that day" |
| D2 | Log a prayer from its circle | Same toast and Undo as on Today; Today shows it too |
| D3 | **Log another prayer** → choose **Witr** → set rakahs to 3 with `Rakahs, one rakah more` / `Rakahs, one rakah fewer` → **Save** | "3 rakahs" Witr listed under Other prayers that day, with Undo in the toast |
| D4 | Open the Witr entry → **Clear this log** | It goes, Undo offered |
| D5 | Change **Day** to yesterday, log Isha | Yesterday's Isha shows Prayed; today unchanged |
| D6 📸 | Section **Quran** | Empty: "Your time with the Quran gathers here" and **Log reading**. With readings: figures for the Hijri month and readings by day |
| D7 | **Log reading** → tap **Surah** → **Choose a surah**, type `Mulk` in **Search**, tap `67, Al-Mulk` → back on the sheet set verses (e.g. 30) → activity **Reading** → **Save** | Toast with Undo; "Al-Mulk" listed today. Typing 31+ verses says "Al-Mulk has 30 verses" and won't save. Search `zzz` says "No surah matches “zzz”…" |
| D8 | Open the reading → change verses → **Save changes**; then **Clear this log** | Updated; then gone with Undo |
| D9 📸 | Section **Dhikr** | A counting circle `Count one more. Subhanallah` (or the chosen dhikr), "One round of 33" |
| D10 | Tap the circle 5 times, then `Save 5 Subhanallah` | Saved as a log for today, counter back to 0, Undo in the toast |
| D11 | **Type a number** → **How many** `100` → **Save** | "Subhanallah · today" or the log shows 100; `0` says "Count at least 1" |
| D12 | **Start again** after counting a few | Counter back to 0, nothing saved |
| D13 | **Add dhikr** → **Name** `Hasbunallah` → **Add** | It's chosen on the circle |
| D14 📸 | Section **Fasts** → **Log a fast** → **Monday or Thursday** → **Save fast** | "Fasts in <month>" and "Fasts this year" count 1; logging a second on the same day warns "There’s already a fast on this day" with **Open that one** / **Log another** |
| D15 | Section **Giving** → **Log giving** → **Sadaqah** → **Save** | Listed with no amount anywhere (by design) |

## E. Growth (**Quick** → **Growth**; section tabs Study, Skills, Health, Intentions)

| # | Do | Expect |
| --- | --- | --- |
| E1 📸 | **Quick** → **Growth** → **Study** | Empty: "No study logged yet" and **Log study** |
| E2 | **Log study** → subject **Tafsir** → way **Book** → `How long, 15 minutes more` twice → **Save** | "Tafsir, today", "Book · 30 min", Undo in the toast |
| E3 | Add a subject from the **Add** chip (`Add a subject`, **Name**), **Add subject** | It's chosen |
| E4 | Open the log → **Save changes** / **Clear this log** | Works, with Undo on clear |
| E5 📸 | **Skills** → **Add a skill** → **Skill** `Arabic language`, **Topic** `Nahw (grammar)` → **Add skill** | Listed with its topic. The same name again says "You already have a skill with this name". |
| E6 | Open the skill → **Say how it’s going** → **Comfortable** → **Save** | "You said it’s going comfortably, on <date>." |
| E7 | Tap the topic → **Covered** (then **Save** if the sheet shows it) | "1 of 1 topic covered" |
| E8 | **Rename or remove** → **Archive skill** (if it has entries) or **Remove skill** | Gone from the list with Undo |
| E9 📸 | **Health** | Four tiles **Sleep**, **Move**, **Food**, **Fitrah**; "Only you can see this." |
| E10 | **Sleep** → **Went to bed** 22:30, woke 5:30 → **Save** | "Last night’s sleep", "7 hr of sleep". A wake-up before bed says "Waking up has to come after going to bed" and holds Save. |
| E11 | **Move** → **Walking** (or **Football**) → intensity **Moderate** → **Save** | Listed with minutes |
| E12 | **Food** → **Honey** → **How much, if you want** `a spoon` → **Save** | Listed |
| E13 | **Fitrah** → **Miswak** and **Clipping nails** → **Save 2 practices** | "Miswak, Clipping nails" listed |
| E14 📸 | **Intentions** | With none: **Write an intention**. Otherwise "Holding now", today's tasks, **All your intentions**, **Tasks on other days** |

## F. Intentions and tasks

| # | Do | Expect |
| --- | --- | --- |
| F1 | **Write an intention** → **Your intention** `Be gentle at home` → **Save intention** | Saved; "Not held yet" |
| F2 | **Hold an intention** → choose it → **Hold this intention** (this week) | "Holding this week" on Growth and on Today |
| F3 | **Add a task** → **Task** `Call Nani about Sunday` → **For which intention, if any** → Be gentle at home → **Add task** | Under "Holding this week · 1 task"; an empty name says "Give the task a name" |
| F4 | Mark the task **Done** | Toast with Undo; counts update |
| F5 | **All your intentions** → open it → **End it today** | "· ended"; then **Archive intention** → under **Archived**, **Bring it back** restores it |
| F6 | **Tasks on other days** | "Nothing planned ahead" or the list |

## G. Your lists (Settings › Your lists)

| # | Do | Expect |
| --- | --- | --- |
| G1 📸 | Profile button → **Your lists** | Ten lists: Places you pray, Other prayers, Dhikr, Fasts, Giving, Study subjects, Ways of studying, Movement, Food, Fitrah practices |
| G2 | **Dhikr** | "Built in" items locked ("Built-in items can’t be renamed or removed."), yours with "In N logs" or "Not used yet" |
| G3 | **Add a dhikr** → **Name** `Ya Hayyu ya Qayyum` → **Add** | Listed as yours. The same name again: "That’s already in your list". |
| G4 | Open it (never logged) → **Remove** | Gone, Undo brings it back |
| G5 | Open one you logged in D13 (`Hasbunallah`) → rename → **Save**; then **Archive** | Renamed everywhere; archived ("This one stays while it’s in your logs"), shown under **Archived** |
| G6 📸 | **Archived** → open it → **Bring it back** | Back in the list and in Worship › Dhikr |
| G7 | **Other prayers** → **Add a prayer** with the switch **Ask how many rakahs** | Shows in Worship › Log another prayer |

## H. Rhythm and reports (tab **Rhythm**)

| # | Do | Expect |
| --- | --- | --- |
| H1 📸 | Tab **Rhythm** | Opens on this **Month**: a calendar of shaded days, **How the shades work**, two totals ("Days logged", "Prayers logged"), and the reports |
| H2 | **How the shades work** → **Got it** | A sheet explaining the shades, e.g. "A deeply present day: 7 areas or more"; "Outlined squares are days still ahead." |
| H3 | **Earlier**, then **Later** | Last month, then this month again |
| H4 | Range **Week** | "Each area, each day" for this week, "This week" counts, no area chips |
| H5 | Range **Quarter** | "Last 3 months", reports without totals |
| H6 📸 | Range **Custom** → **Choose the dates** sheet: **From**, **To** → **Show these dates**. Then **This year so far** | The chosen range shows. An end before the start says "The end date is before the start date. Choose a later one." The year scrolls sideways ("Swipe sideways to see the whole year…") |
| H7 | Area chip **Prayer** | Days shaded by the five prayers; the Prayer report offered |
| H8 | Tap today's square → **Open this day** | A sheet with what was logged today (the prayers, Quran, dhikr, fast, study, health from sections C to F) |
| H9 📸 | Open each report: **Prayer**, **Quran**, **Dhikr, fasts and giving**, **Study and skills**, **Health**, **Intentions and tasks** | Each opens with its title and figures that match what you logged: e.g. Prayer "Each prayer", "At the masjid"; Health "How you slept", "No calories, weight or targets, by design."; Giving "Amounts are never asked for or shown." |
| H10 | In a report: **Change** → pick **Last 30 days** → **Show these dates**; then **Back to Rhythm** | The report follows the new dates; Back returns to Rhythm |

## I. Settings, Profile, Prayer times, Connection

| # | Do | Expect |
| --- | --- | --- |
| I1 📸 | Profile button → **Profile** | **Where you live**: **Your name**, **Age (optional)**, city and country, "Only you can see this." |
| I2 | Age `17` → **Save changes** | "Age can be from 18 to 120", nothing sent |
| I3 | Change the city (**City** search, e.g. `London`, pick it) → **Save changes** | "Prayer times will move to London", toast without Undo; Settings shows the new place |
| I4 📸 | **Prayer times** | Today's five times, the method, the place, **Adjust each prayer**, **Calculation method** |
| I5 | **Adjust each prayer** → nudge Fajr by a few minutes → save | Today shows the adjusted Fajr |
| I6 | **Calculation method** → pick another → back | Times change accordingly |
| I7 📸 | **Connection** | Header `Connection`: **Muhasabah server** "Working" (or "Waking up"), **Your saved data**, "Everything is synced", **Check again** |
| I8 | **Check again** | Reads "Checking", then the state again |
| I9 | **Account** → **Change password** and **Change email** | Each opens its form; leave without saving (Back) |
| I10 | `Close settings` | Back to the tab you came from |

## J. Offline and cold start

| # | Do | Expect |
| --- | --- | --- |
| J1 | Turn on airplane mode: `adb shell cmd connectivity airplane-mode enable` (or pull down Quick Settings and tap Airplane mode) | — |
| J2 📸 | Today → log the latest prayer that isn't Upcoming (one not yet logged; clear it first if needed); Worship › Dhikr → save a count; Growth › Health → log sleep | Each toast ends "· saved on this device, will sync". Nothing says it failed. |
| J3 📸 | Profile button → **Connection** | "Muhasabah can’t be reached right now" or "Offline"; "N entries waiting to sync"; "Anything you log still saves on this phone." |
| J4 | Force-stop and reopen while still offline: `adb shell am force-stop com.muhasabah.app && adb shell am start -n com.muhasabah.app/.MainActivity` | Opens to Today with the offline entries still shown (they're on the phone). Screens with nothing cached say "Couldn’t load …" calmly with Try again; logging still works. |
| J5 | Airplane mode off: `adb shell cmd connectivity airplane-mode disable`; wait 30 seconds | Connection shows "Everything is synced"; the entries are on the account (sign in on another phone or check Rhythm › today) |
| J6 📸 | **Cold server.** Leave the phone and the app untouched for 20 minutes (the free server sleeps after about 15). Then reopen the app | "Waking things up · This can take up to a minute." on the Opening screen or as a calm banner; within about a minute, Today loads. No "Something went wrong", no error toast. Log something during the wait: it's kept and sent once the server is up. |
| J7 | **Cold app.** `adb shell am force-stop com.muhasabah.app`, then launch | Splash, then Today (still signed in), in a few seconds |

## K. Links, Back, and the unexpected

| # | Do | Expect |
| --- | --- | --- |
| K1 | `adb shell am start -a android.intent.action.VIEW -d "muhasabah://worship?section=quran" com.muhasabah.app` | The app opens on Worship › Quran |
| K2 | `adb shell am start -a android.intent.action.VIEW -d "muhasabah://no/such/page" com.muhasabah.app` | "This page isn’t here" with **Go to the start**, which leads to Today |
| K3 | `adb shell am start -a android.intent.action.VIEW -d "muhasabah://dev/components" com.muhasabah.app` | Redirects home; the developer gallery never shows in a release |
| K4 | On any focused screen (Settings, a report), press the system Back | Goes back one screen; on a sheet, closes the sheet |
| K5 | Rotate the phone | Stays portrait |
| K6 | Turn on dark mode (Quick Settings), reopen | Dark colours throughout, splash dark |
| K7 | Settings › Accessibility › font size largest, reopen Today and a sheet | Text grows; the tab bar grows with it; nothing is cut off |

## L. Clean up (optional)

Profile button → **Account** → **Delete account** → **Before you go** → **Confirm it’s you** (**Your password**) → **Last check** (**Code from your email**; "This can’t be undone") → **Your account has been deleted**. Only for the throwaway account from A3.

## M. Back to your own account

When the run is over (whether or not you did L): if you signed out of your own account in step 0, sign back in to it. On **Welcome**, tap **I already have an account**, type your own email and password, **Sign in**. Check that Today shows your own name and entries, and that Profile button → **Connection** says **Everything is synced**.

---

## What to send back when something fails

For each FAIL or BLOCKED, one block:

```
Step:        D7
Expected:    Toast with Undo; Al-Mulk listed today
Saw:         <what happened, in words>
Screenshot:  <the 📸 or one taken right then>
On screen:   <the MCP's element list for that screen, trimmed to the relevant part>
Network:     Wi-Fi / airplane mode; curl health: <code> <seconds>
Build:       versionName / versionCode from "Before you start" step 2
Log:         the lines of /tmp/muhasabah-run.log from a minute before to the failure,
             or: adb logcat -d --pid="$(adb shell pidof -s com.muhasabah.app)" | tail -200
Repeats?:    yes / no / once in N tries
```

A crash (the app closes) always gets the `AndroidRuntime` / `FATAL EXCEPTION` lines from the log. At the end, a table of every step with its result code, and the full `/tmp/muhasabah-run.log` as a file.
