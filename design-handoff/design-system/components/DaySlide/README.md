# DaySlide

The whole day as one bar to slide along. Each thing of the day is a piece of it: the five prayers tall, what the routine asks and the day's tasks small. Chosen by Rizwan on 27 December from three bars to try, in place of the DayArc on Today.

**Provide:** `pieces` in the order the day goes (`{ id, name, prayer, state, amount, words, action, options }`), `onPress(piece)` (pulled up, or a screen reader's action), `onOpen(piece)` (what a tap on the piece opens), `next` (the prayer that comes next, top left), `count` ("7 left", top right) and `whole` (the words once everything is done). `aside` stands at the right of the name, for one button of the page's own.

**How it is used**
- Slide: the pieces grow under the finger and the title over the bar names the one it's on. Sliding never does anything by itself.
- Pulling a piece up 72px does it, and pulling a done one down takes it back. What was done is said with an Undo beside it.
- There is no button for it (30 December): a tap on a piece, or on the wide name over the bar, opens its sheet, where one press logs it; and its row in the lists has its circle.
- A tap on a piece chooses it and opens what its row in the list opens: the same sheet, so both always offer the same. A done one opens too, with what was chosen, to change it. A prayer still to come only gets its name, as its row can't be pressed either.
- The piece grows as the finger comes down. A tap is on the nearest piece as it is drawn; a prayer's name under the bar is part of it. A finger that moves 7px is sliding or scrolling, and opens nothing.
- What is done fills from below, leaps, and a wave runs out through the rest. After the last thing two waves run and all the pieces close up into one bar.
- After something is done the bar goes on to what's next: the prayer whose time it is, then what can be done now.

**By hand** (the six Rizwan chose on 28 December; `day-hand.ts` reads the finger, and is the only thing that does)
- A finger at rest for 350ms holds the piece it is on. `HOLD_MS` is the one place to change that. A finger that moves first slides; one that goes up or down first is the page's. So nothing below ever begins by sliding or scrolling.
- Held, then up: an amount fills, step by step, and the bubble shows the number it will log. Only where there is an amount. Letting go where it began does nothing.
- Held, then along: what is swept over is marked, and done together on letting go. A prayer whose time has come and that isn't logged is picked up too, but the sweep never logs it: once the finger lifts, the app asks once how the prayers in it were prayed, and only that answer logs them (`useSwept`). Prayers still to come, and one said to be not prayed, are passed over. Closed without an answer, the things stay done and no prayer is logged. One Undo takes back all of it.
- Held, then down: the piece comes out and goes where it is let go, for today only. Prayers don't move, and nothing moves in the lists. Undo puts it back.
- Slid to an end that leads to another day: that day comes in from there as far as the finger goes, with its name over the bar. Letting go 5px inside the bar's end or nearer goes there (25 from the edge of the glass, where a thumb in a case still gets); turned back, it stays, however long it waited there: nothing goes by itself. A quiet arrow marks such an end, in 16px of its own that the pieces keep out of, and a tap on it goes there. Today's right end has none, because it leads nowhere. Another day can be filled in like today, and "Back to today" is over the bar.
- Two fingers together: seven days, then the last five weeks, both ending today, shaded as Rhythm shades them. A tap goes into a day; two fingers apart come back.
- The phone gives a light tick for each piece passed, by its own touch setting. The website has none, and says so under "How the bar works".
- On the website: the left mouse button does what a finger does, and two fingers on a trackpad, or Ctrl and the wheel, step back and in without zooming the page.
- Every one of them is also under the "…" by the count, as buttons. That is the way for a screen reader, a keyboard and anyone who doesn't want to hold.

**Pieces:** done is filled `accent`; a part of an amount fills a part; open is a quiet shape in the line's colour; the prayer whose time it is has an `accent` outline; a prayer to come is hollow and its button is a clock.

**Do**
- Keep the lists under it. There each thing has its name in full and a circle to press once; a small piece has no name until it's touched.
- Let a finger that goes up or down first scroll the page.
- On Android, keep the phone's back swipe off the bar itself: it begins over Fajr and Isha, and would close the app.
- Put things where they belong in the day: morning ones after Fajr, daytime ones after Dhuhr, evening ones after Maghrib, and those for any time shared out between the prayers, so that the five never crowd together.
- Under reduced motion every piece is where it ends at once; sliding, the button and the pull still work.
- To a screen reader it is one slider: "Asr, Now, not logged yet. 7 left". A swipe moves along the day, a double tap opens what it's on, and doing it, or taking it back, is among its actions. On the web Enter or Space opens it, and so does the name over the bar, which is a stop of its own.

**Don't**
- Don't sum up what wasn't done. From seven in the evening a day less than half done says "1 done today", and with nothing done it says nothing.
- Don't ask for a prayer on an excused day, and don't tell someone who comes back after days away how much there is.
- A prayer made up counts as whole as any other. One that wasn't prayed is not counted as left: "Can still be made up".
- Don't show a sum, a streak or a gap on another day or in the weeks. A day with nothing on it is only a light one, an excused day says so, and before their first day nothing is drawn.
- A finger that only stops the page as it runs opens nothing.
- A task left from an earlier day isn't a piece until it's done.
