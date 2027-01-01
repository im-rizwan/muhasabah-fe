# Design notes

Deliberate differences between the app and the design handoff, and the choices made where the handoff left one open. Each entry says what the design shows, what the app does, and why, so design can confirm or ask for a change.

## The review of 22 December

The owner asked for every screen to be reviewed and polished, with full design freedom. These changes were made to the design system itself (`design-handoff/design-system`), so they are not differences from it:

- **One circle for marking things done** (Mark, CheckRow): one press marks, the next takes it back. It replaced a circle that cycled through three statuses.
- **Cards are lighter than the page** in light mode (`surface` was darker than `canvas`); pressed and hovered states use `surface-sunken`.
- **One heading style** (SectionTitle) and no small capitals.
- **Phone-width web has the app's tab bar** instead of a menu button and drawer; tablets have a slim rail.
- **Today** is one day card, then tasks, then the rest; its illustration went, so the prayers start at the top.
- **Welcome** sizes its art to the room the words leave, and scrolls in a very short window.

### Past logs read as a diary

- **Design:** Quran, Study, Health, Fasts and Giving showed each past day as a heading over its own card.
- **App:** one card for this week, one for the rest of the month, then one a month, with the day in the margin beside the first thing logged on it (`DiaryList`).
- **Why:** most days hold one log, so half of the page was headings.

### Forms

- **App:** the number in a Stepper is typed in place (`typed`), so the sheets "Verses" and "How long" are gone, and with them the two captions that explained them. Every sheet has the close button, on phones too, and no Cancel. A new night of sleep never opens as more than 24 hours.
- **Why:** 6,000 steps was 1,200 presses of +, and some sheets had no visible way out on a phone.

### Dhikr counter

- **App:** "Start again" and Save appear with the first count; until then a line says how to count.
- **Why:** a page that opens on two grey buttons looks broken.

### Movement between tabs, and the small tiles of a mark

- **Design:** tabs change at once; a logged mark settles and nothing else.
- **App:** the pill in the tab bar slides (`TabBar`), the pages shift 20 and fade (`tab-motion.ts`), and so do the parts of Worship, Growth and Plan (`Arrive`, `SectionTabs`). A mark opens small tiles round its circle (`Mark`, `tiles.ts`). On an iPhone with iOS 26 the bar and the change of page are Apple's own.
- **Why:** the owner asked on 24 December for fluid movement and for a moment of joy that belongs to the app, not confetti. All of it runs on the native side, never holds a press back, and is gone under reduced motion.

### The dhikr circle counts to a number

- **Design:** 33 beads and no target.
- **App:** 33, 100, 1,000 or any number, chosen under the circle and kept for each dhikr on the device. The circle has as many points as the number. Past 100 points can't be told apart, so it goes round in hundreds: a tap still lights one point, and a small ring inside has a point for each hundred (a line when there are more than twenty). From 40 on, every tenth point is a little larger.
- **Why:** the owner asked for it on 24 December. A point always means one count, whatever the number, because that is what makes counting feel good.

### A skill's topics

- **Design:** each topic opened a sheet with "To learn" and "Covered", and covered ones moved to the top.
- **App:** each has the circle: a press marks it covered, in place, with Undo; the words still open the sheet. Entries read as a diary.
- **Why:** ticking a topic off is the good part of learning it, and it was three presses away.

### Settings

- **App:** the person at the top (their profile), then Prayer times, Your lists, Account and Connection in one card.
- **Why:** Profile was there twice, Places you pray was there and in Your lists, and four headings stood over five rows.

## The Qibla

- **Pictures:** 14 to 18 of the set approved on 23 December 2026 (turning, facing, a weak compass, no location, dark).
- **Android turns with the phone from the saved city too, without the location permission (PROPOSED).** The picture without the location is an iPhone's: Apple gives the compass only with it. Android doesn't ask for that, so there the dial works at once, says "From Pune, your saved city", and offers "Use my location" under it for someone who travels.
- **Android's compass is our own small module** (`modules/compass`). expo-location's takes the grade of whichever sensor spoke last, so a compass that needs calibrating can pass for a good one. Ours takes the magnetic sensor's own grade and compares the field with what the earth's should be there, so a magnet in a phone's case is noticed.
- **Facing** begins within 5 degrees and ends beyond 8. It's said in words, drawn with a check and a filled dial, felt in the hand once, and spoken by a screen reader. A compass that doubts itself never says it.
- **Not drawn (PROPOSED):** starting ("Hold the phone flat"), a phone without a compass, no saved city, and close to the Kaaba: when the place isn't known well enough for the direction to be within 5 degrees (a saved city within about 170 km, the phone's own place within a few hundred metres), no direction is given.
- **The web** gives degrees and words. Browsers can't say how good a compass is, and most computers have none.
- **The exact place** is used at once on the phone; it's never kept or sent (`src/services/here.ts`).
- **While the phone is still finding itself** the saved city stands in after two seconds and says so ("From Pune, until your phone finds you"). A place known only to a country or a region is treated as no place, never as "close to the Kaaba".

## The Quran's words

- **The text is King Fahd Complex's, in their own font, unchanged.** Amiri, the design's Arabic face, stays for names and duas: it draws some of this text's marks wrongly.
- **Nobody types a verse.** `scripts/quran/pack.mjs` copies whole verses from the publishers' files and stops at anything unexpected; tests keep a fingerprint of every text and of the font.
- **Two juz begin a verse from where King Fahd's list puts them** (the 4th at 3:93, the 11th at 9:93): the mark in their own text stands there, and so do printed copies and Tanzil.

## Reading, and what is kept of it

- **A verse opens exactly at the top.** The reader has a list of its own (`ui/VerseList`, `span.ts`): the platform's guesses heights it hasn't seen, and opened a few verses early. The last verses get room under them, so they stand at the top too.
- **A long verse stands under its note field (PROPOSED),** so the field and Save note stay above the keyboard. The pictures drew only a short one.
- **One measure says how far someone is** (`src/features/quran/reading.ts`), and everything shows the same: the check beside a verse, "Read 1 to 12" at the foot, the question when they leave, and the place to carry on from. Before, the question and the place each had rules of their own, and a reading under 15 seconds was passed over without a word.
- **How it counts:** a verse counts while it is on the screen once this person, at their own pace, could have read down to it. Their pace is learned from how fast verses leave the screen, and begins at two Arabic words a second. A verse that has left counts if somebody quick (five words a second) could have read it in that time. One whose end was never on the screen doesn't count. A page being open isn't reading, so nothing is logged without a press.
- **Nothing on the page is a surprise when leaving (PROPOSED).** The small line at the foot is there exactly when leaving would ask. A press on it logs without leaving. "I read up to here" on a verse sets the end.
- **Offered once, however they leave (PROPOSED).** Back asks on the sheet. A swipe, the browser's Back, or the app being closed: a line at the foot of the next page, "You read Al-Mulk 1 to 12", with "Log it" and a cross. It stays until it is answered, takes no part of the page away, and logs on the day it was read, for up to a week. Android's Back on the sheet goes on leaving and is no answer, and neither is a sheet closed within a second.
- **It waits on this device alone,** locked beside the records (`Keep.beside`), and the server can't tell that somebody read (review 109).
- **A verse opened and left moves no place; reading or moving on does, at once.** Somewhere far off becomes a place of its own after two seconds there. "Where you were before" has the last five.
- **Pages are counted by verse, and only whole ones.** Halves of two readings make a page; nine tenths of one doesn't. A reading logged by hand says how many verses and not which, so it fills no pages, as before.
- **The Quran has a place of its own on Today:** its button goes on from where they stopped, and under it stands what they set out to read. That row opens its count, as every habit does, for someone who reads from a mushaf too.
- **"Log by hand" is quiet** (the picture has it beside "This week"), because reading here logs itself with one press. With nothing in the list it is a button.
- **Bookmarks, notes and places count for nothing.** They are no log, no first day and nothing in Rhythm.
- **The verse and the words of a search stand after the # of an address,** which a browser never sends, and the address bar leaves it out: neither the web host nor the browser's history holds what someone reads. A reload goes on from the place.

## Across the app

### Offline: what takes something away or changes it keeps its Undo (PROPOSED)

- **Design (TD-, OP-, QR-, DK-, FC-, GR-, HL-, IN-, PR-Offline):** a log made offline confirms with the check, the short subject and "· saved on this device, will sync", with no Undo. "Task marked done" is drawn the same way. No design draws a delete, an archive or an edit offline.
- **App:** logs, adds and "Task marked done" follow the design. A delete ("Witr cleared"), an archive ("“Read Al-Kahf” archived" for list items, intentions, skills and topics), "“Be gentle at home” ends today", an edit ("Changes saved", "Dhuhr saved", "Topic saved") and a rename ("Name saved") keep their Undo offline, with the same words and the offline suffix.
- **Why:** a log stays on screen, so it can still be changed or cleared there; the toast's Undo isn't the only way back. A delete or an archive takes the item off screen, and an edit replaces what was there, so the toast is the only way to put it back (the Toast guide: Undo for every log and deletion). The app decides a delete from the request itself, so clearing a log that never left the device (which cancels it rather than queueing a delete) keeps its Undo too.

### A note over 500 characters

- **Design (GR-Study-note-error):** the field shows "Notes can be up to 500 characters. This one is 513." and Save stays enabled.
- **App:** the same on every sheet with a Note (Today's details, Other prayers, Fasts, Giving, Study, skill entries, Sleep, Food, tasks and holds). Pressing Save (or Done) then sends nothing: the note takes focus so it can be cut down, and a screen reader hears the error. (PROPOSED: the design doesn't draw the press.)

### Older months page one month at a time, skipping empty ones (PROPOSED)

- **Design (QR-History):** "Show October" under the list adds the next month back; "Showing December and November" names the months on show. Study, Health and Tasks aren't drawn with it.
- **App:** Study, Health and Tasks page their days the same way. "Show …" jumps to the nearest month that has entries, so it never adds a month with nothing in it; the caption still names every month between ("Showing December, November and October"). When the current month has nothing, the list opens on the nearest month with entries, so the caption reads "Showing December and November" before any press.
- **Why:** the same gesture should read the same everywhere, and a press that adds an empty month would look like it did nothing.

### Tasks: "Coming up" pages ahead (PROPOSED)

- **Design (IN-Tasks-days):** Coming up lists the days ahead, with no paging drawn.
- **App:** Coming up pages forward by month, soonest first, with "Show January" (and Earlier pages back). A task can be planned up to a year ahead, so the list would otherwise grow without end.

### The Hijri month's spelling is the same everywhere

Growth's "This month" (the Hijri month, IN-Hold) now uses the spelling Today uses: "Rabi’ al-Thani", not "Rabi al-Akhir". Neither design draws that month; one spelling across the app is better than two.

### Android answers a press with a colour, not a ripple

- **Design guide (1-platforms.md):** presses on Android ripple in the accent colour.
- **App:** a press shows the control's pressed colour, as on iPhone. No control uses `android_ripple`, and ESLint refuses it.
- **Why:** in React Native 0.81 a ripple cuts the view off from its own background (`setFeedbackUnderlay` in BackgroundStyleApplicator.kt makes a new background and drops it). The ripple never showed, and the view never repainted: after a switch between light and dark, the tiles on Today and the selected tab kept their old colours. When React Native fixes it, ripples can come back.
- **The phone's own bars** follow through `modules/system-bars`, a small Android module of our own: Android sets the icons on them when a window opens and leaves them so.

### The day is a bar to slide along, not an arc

- **Design:** the DayArc over the five prayers, in one card.
- **App:** the whole day over everything else on Today, as pieces to slide along and to do from there (`DaySlide`, `day-slide.ts` for how it moves, `day-pieces.ts` for what is in it). The prayers' card starts with Fajr.
- **By hand on the bar:** holding fills or moves one thing, and never several at once; an arrow at an end leads to the day beside, which comes in as the finger nears it; two fingers step back to seven days and five weeks. Both end today rather than on a Sunday or a month's end, so they are never mostly empty. The rules are in the DaySlide README.
- **Why:** the owner asked to see what is left of the day, and to feel each thing being done. They turned down pictures and patterns and chose this bar on 27 December.
- **Sliding ticks in the hand on Android too** (`haptics.pass`, the system's lightest tick), because the finger covers the piece it is on; the last thing of the day gives one soft double tap (`haptics.whole`).
- **A tap on a piece opens its row's sheet** (28 December, asked for by the owner after a day with it), so a prayer can be logged late, not prayed or made up from the bar. It opens the sheet of a Quran habit too, where the row's words go on reading: a tap on the bar never leaves Today.
- **No round button beside the name** (30 December; the owner found it of no use). A pull, a tap on the piece or its name, and the lists below all log, and what the bar logs is said with an Undo.


### Today below the bar (30 and 31 December, the owner's choice of three drawings)

- **Before:** eight sections, almost three phone screens, and the Quran in four of them.
- **App:** each thing stands in one part only. **Worship first:** the five prayers, and under them, behind a band called "Beyond the five", the worship someone added. Nobody takes what they chose for something asked of everyone, so the two never look alike. The heading is "Ibadah today" then, and "Salah today" with nothing added. Then the **Quran**, then **Routine, Tasks and Goals** in one place, then **Screen time**, then one row to log anything else.
- **What is ibadah** goes by the kind of the habit, by a few words in a name they wrote themselves, and by the place of a list of their own (`routine/ibadah.ts`). Anyone can move a habit with "Show it with your ibadah" in its sheet.
- **The tabs open on Tasks** while one is to be done today, else on Routine (`opensOn`), and stay where they are put for the day.
- **Lists are short:** three under the prayers and the Quran, five under a tab, the rest one press away with what was done before they came (`fold.ts`). A tick never moves a row while they are on the page, and something just added is always seen.
- **"Task" beside what the bar is on** writes one down from the top of the page.
- **Screen time** shows how long the phone was used only where the phone tells (Android) and only once it was allowed. Before that it says what it can do and asks for nothing. An iPhone says that there is no time to show, and the website that this is in the phone app. No figure is weighed, and no word tells off. It can be taken off the page.
- **Another day in the bar is another page** (`DayPage`). One rule: what stands there belongs to that day, and a tick or a log goes to it. So its name is at the top and in its headings, and what is only ever about now isn't there: where they stopped in the Quran, the goals, what is coming up, a new task and screen time. Today is back when they come back to the page, or open the app after a minute or more away.

### A finger glides along every row of choices

- **Design:** tabs, segments, days, ratings and chips are pressed.
- **App:** they can also be slid along (`src/components/glide`): the thumb goes with the finger, each choice passed gives the lightest tick, and the one it is let go on is chosen with a clear one. Off the row nothing is chosen. A tap is felt too, and all of it on Android as on an iPhone (`haptics.pass`, `haptics.land`), as the phone's own setting for touch feedback has it.
- **Where:** the tab bar, SegmentedControl, SectionTabs, DayStrip, Rating, and the rows of chips of which one is chosen (`GlideRow`), a list's icons among them.
- **Where not:** choices under each other (RadioGroup: that way the page scrolls), choices of which several can be made (a finger that passes over them wouldn't know which to change), and steppers and switches.
- **Nothing opens by accident:** a finger let go on Quick, or on a chip that opens something ("Another day", "Add a place"), leaves everything as it was. The pages of the bar and the periods of Rhythm are choices, so letting go on "Dates" opens its dates, as a press does.
- **Section tabs wider than the screen** (large text) go on scrolling; a finger that begins on the current one glides.
- **On an iPhone with iOS 26** the bar is Apple's own and slides by itself. The app adds the tick for each tab (`modules/tab-feel`) and the clear one as another opens. Apple's bar has no way to take a slide back: let go above it or past its end, the tab the glass was last on opens. Quick never does.
- **The web** has no vibration that every browser gives, so it only slides; Settings says that the phone app also lets you feel it.
- **Under reduced motion** the thumb steps from one choice to the next.
- **Why:** the owner asked for it on 30 December, for the bar to feel as the day's bar does, and everything like it.

### Quick stands apart in Apple's bar too

- **Before:** on an iPhone with iOS 26 Quick was a fifth item among the four tabs, told apart by nothing.
- **App:** it has a glass circle of its own at the end of the bar, filled with the accent, with the bolt and its name, as the round button beside the capsule (`QuickButton`). iOS gives such a circle to the item with the search role; its picture, name and what VoiceOver says are Quick's own.
- **Its colour is in the picture** (`assets/tab-icons/quick-round-*`, one for each theme, made by `scripts/generate-tab-icons.mjs`): Apple's bar gives one item no colour of its own.
- **Why:** the owner saw it on an iPhone on 31 December: it opens a sheet and is no page, and nobody could tell.

### The routine is put in order by dragging, once for every day

- **Design:** a plain list of what the person does every day; the order couldn't be changed.
- **App:** the list on Plan › Routine is the day from top to bottom. The five prayers are thin lines in it that stand still, and every habit has a grip to drag it by (`DragList`; the rules of the order are in `features/routine/order.ts`). Today, its bar, a past day and the reminders' list follow it.
- **What a drag says:** after which prayer it stands, and behind what. A thing for any time stays one. A morning, daytime or evening thing that is put in another part of the day becomes one of that part, which is said, with an Undo. Until something is dragged nobody's day changes: habits stand where their part of the day has them, as before.
- **Moving a piece on Today's bar is still for that day**, and its notice offers "Every day". Tasks and things of the person's own lists have only the day.
- **The grip takes the finger as it comes down**, not after a few points or a rest: on an iPhone the page takes a slow or slanted finger first. A finger that rests on the row lifts it too, on phones. Near an end of the page the page goes on.
- **Without dragging:** "Its place in your day" in a habit's sheet, "Move up" and "Move down" among a row's actions in VoiceOver and TalkBack, and the arrow keys on the grip in a browser.
- **Why:** the owner moved the same pieces on the bar every morning (30 December).

### One main routine, and others beside it (1 January, the owner's rule)

**What it was:** one "for a while" routine at a time. It stood in place of the main one, could make it smaller or leave things out, and turning a second one on put the first away.

- **The main routine is always on.** Nothing makes it smaller, leaves something out or takes its place. Ramadan, Travel and A hard week have no power of their own: where someone has one it is an ordinary other routine.
- **As many others as they like, each with a last day or none.** A new one is on from today, until it's turned off.
- **A habit in two of them is there once and counts once,** at the size of whichever asks for everything the other does. Where neither does (other days, another unit), the main routine's holds.
- **On Today each stands under its own name, below what the main one has:** its worship with the prayers, the rest in the Routine tab. The name folds it. When the day is full the later ones start as one line each.
- **Coming from the older way:** the day of the update is the first under this rule. Days before it are counted as they were. Someone whose main routine had been replaced is told, once, that it's back.

### What Today has to say is one low line, and closes

- **Design:** a ReturnBanner or a Notice over the day, each with a paragraph and buttons, and a card of three buttons about reminders.
- **App:** one `NoteStrip` at a time over the day (`features/today/notes.ts`), with a cross. The page it leads to has the paragraph.
- **Why:** the owner asked for it on 28 December: whatever comes up must close at once and leave the bar and the list in sight.
- **Closed is for good, for the same thing.** What still matters is a quiet line at the end of Today, and has its place in Settings: the recovery code, prayer times that aren't set, another place while travelling, and what couldn't load. What is about the recovery code or the key also comes back a week later (asking a browser to save one: the next day) for as long as it's so, as after "Later" before: whoever loses their only device without a code loses every entry.
- **A history about to be erased** still comes up as a sheet at every start until its day, because it is a question ("Keep my entries" or "Erase them"). It can be closed, which answers nothing, and then leads from the end of Today and from Settings, Recovery code. On the device that began again, the day the earlier entries go stands before every other note: closed for the day, back the next, with "Get your earlier entries back" at the end of Today meanwhile.

### A habit's week is drawn, not written

- **Design:** "2 of 3 this week" among the words under the habit.
- **App:** three small pieces at the end of its row, two of them full (`WeekPieces`). A screen reader still hears the words.
- **Why:** the owner asked on 27 December for progress to be seen where it was only said, in the shape of the day's own bar.

### The dhikr counter buzzes on Android too

- **Design guide (1-platforms.md):** haptics are listed for iOS only; Android answers a press with a ripple.
- **App:** every haptic is iOS only except the dhikr counter, which gives a light tap each count and a slightly stronger one each time the circle is full on iOS and Android (flows/07 gives it to every platform).
- **Why:** counting without looking at the screen is what a tasbih counter is for.

## Onboarding and Profile

### Minimum age 18 (decided change)

- **Design (Auth-Profile-about-errors, screen 20; PR-Profile-errors; flows/13):** "Enter an age between 6 and 120, or leave it blank." on About you, and "Age can be from 6 to 120" on Profile. flows/13 says "Age optional, 6 to 120".
- **App:** the same sentences with 18: "Enter an age between 18 and 120, or leave it blank." and "Age can be from 18 to 120". Age is still optional; an empty field is fine.
- **Why:** the owner decided on 24 December that Muhasabah is for people aged 18 and over (13 since 16 December, and 6 in the PRD). The question before sign-up asks for that; the age here stays a number they may give.
- **Older accounts:** an account saved before this may hold an age under 18. It is kept as it is. Profile checks the age only when it is changed, so the name and place can still be saved; a new age has to be 18 to 120, or left empty. The ledger under the screens still takes 13 (`src/ledger/server`): an age that an older version left waiting to be sent must not be refused after an update.
- **The age helper** on About you said it was for "simpler wording for children". Nothing uses the age that way and no one under 18 can make an account, so it now reads "Only you can see it."
### Signing up asks two things more

- **Design (07):** email, password and "By continuing, you agree to the Terms and Privacy Policy."
- **App:** first a page of its own, "How old are you?", with "Under 18" and "18 or over" and neither chosen. Only an adult goes on to the email address and the password. Anybody else reads "Muhasabah is for adults for now". That answer is neither sent nor kept: it's forgotten when the app is closed.
- **App:** a box to tick, never ticked beforehand, in place of "By continuing, you agree". It's there once a build knows both pages and their day (`EXPO_PUBLIC_TERMS_URL`, `EXPO_PUBLIC_PRIVACY_URL`, `EXPO_PUBLIC_TERMS_VERSION`), and that day goes to the server with the sign-up.
- **Why:** the owner's decisions of 24 and 28 December.

- **Steps:** setting up is five pages (account, email, about you, where you are, prayer times), and the last three all said "Step 3 of 3". They now count to 5.

## Rhythm (page 15)

### Intentions and tasks report: tasks done by week

- **Design (RH-Report-tasks):** tasks split into Done, Doing and To do.
- **App:** "Tasks done this month" as bars by week (by month for ranges longer than seven weeks), plus the intentions held.
- **Why:** only finished tasks count, and nothing is counted against the person (product rule of 15 December). Open tasks would be a count of what's left undone, so the report shows when tasks were done instead.

### Open this day only for today

- **Design (RH-Day):** the day sheet shows "Open this day" on a past day.
- **App:** the button shows only when the open day is today, and goes to Today.
- **Why:** there is no screen that opens a past day. Today shows today only, Worship takes no date, and Salah keeps its own day, so a button on a past day would lead nowhere. If design wants it on past days, it needs a past-day screen first.

### Year view: month labels inside the card

- **Design (RH-Year):** the month names sit above the calendar card.
- **App:** they sit inside the card, over the week each month begins in, and scroll sideways with the squares.
- **Why:** inside the scrolling card they always line up with their columns. Above the card they would need a second scroller kept in step with the first.

### "Today" is the phone's own day

The calendar's today, the current week, month and quarter, the last day a report may end on, and the day the account began all follow the phone's calendar, the same day every log is dated by (Today, Salah and Worship). The profile's time zone follows the prayer location, which can be another city's, so it isn't used here.

### Unsent entries and the totals (PROPOSED copy)

The calendar, and "Days logged" (counted from it), include entries made on this device that the server's answer doesn't hold yet: still queued (offline), or sent a moment ago and not yet read back. The other totals come from the server. While an entry still queued on this device falls in the range, one line under the totals says so. An entry already sent but not yet read back stays on the calendar without the line: it isn't on the device any more, and the line would otherwise appear for the length of a refetch after every log made online.

- Under the stats: "Entries still on this device show on the calendar and in Days logged now. The other totals add them once they're sent." (or "…show on the calendar now. These totals add them once they're sent." when the stats don't include Days logged).
- Under the week's counts: "Entries still on this device show in the grid now. These counts add them once they're sent."

### Archived skills in the Study and skills report

An archived skill with entries in the range keeps its row in "How your skills moved", but has no chevron and doesn't open: its page would only say it isn't here any more.
