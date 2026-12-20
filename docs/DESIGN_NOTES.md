# Design notes

Deliberate differences between the app and the design handoff, and the choices made where the handoff left one open. Each entry says what the design shows, what the app does, and why, so design can confirm or ask for a change.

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
