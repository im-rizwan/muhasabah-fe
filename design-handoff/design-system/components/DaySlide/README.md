# DaySlide

The whole day as one bar to slide along. Each thing of the day is a piece of it: the five prayers tall, what the routine asks and the day's tasks small. Chosen by Rizwan on 27 December from three bars to try, in place of the DayArc on Today.

**Provide:** `pieces` in the order the day goes (`{ id, name, prayer, state, amount, words, action, options }`), `onPress(piece)` (what the round button does), `onOpen(piece)` (what a tap on the piece opens), `next` (the prayer that comes next, top left), `count` ("7 left", top right) and `whole` (the words once everything is done).

**How it is used**
- Slide: the pieces grow under the finger and the title over the bar names the one it's on. Sliding never does anything by itself.
- The round button, 44 to look at and 48 to touch, does the chosen thing, and so does pulling its piece up 72px. Pulling a done one down takes it back.
- A tap on a piece chooses it and opens what its row in the list opens: the same sheet, so both always offer the same. A done one opens too, with what was chosen, to change it. A prayer still to come only gets its name, as its row can't be pressed either.
- The piece grows as the finger comes down. A tap is on the nearest piece as it is drawn; a prayer's name under the bar is part of it. A finger that moves 7px is sliding or scrolling, and opens nothing.
- What is done fills from below, leaps, and a wave runs out through the rest. After the last thing two waves run and all the pieces close up into one bar.
- After something is done the bar goes on to what's next: the prayer whose time it is, then what can be done now.

**Pieces:** done is filled `accent`; a part of an amount fills a part; open is a quiet shape in the line's colour; the prayer whose time it is has an `accent` outline; a prayer to come is hollow and its button is a clock.

**Do**
- Keep the lists under it. There each thing has its name in full and a circle to press once; a small piece has no name until it's touched.
- Let a finger that goes up or down first scroll the page.
- On Android, keep the phone's back swipe off the bar itself: it begins over Fajr and Isha, and would close the app.
- Put things where they belong in the day: morning ones after Fajr, daytime ones after Dhuhr, evening ones after Maghrib, and those for any time shared out between the prayers, so that the five never crowd together.
- Under reduced motion every piece is where it ends at once; sliding, the button and the pull still work.
- To a screen reader it is one slider: "Asr, Now, not logged yet. 7 left". A swipe moves along the day, a double tap opens what it's on, and what the round button does is among its actions. On the web Enter or Space opens it; the round button is a stop of its own.

**Don't**
- Don't sum up what wasn't done. From seven in the evening a day less than half done says "1 done today", and with nothing done it says nothing.
- Don't ask for a prayer on an excused day, and don't tell someone who comes back after days away how much there is.
- A prayer made up counts as whole as any other. One that wasn't prayed is not counted as left: "Can still be made up".
- A task left from an earlier day isn't a piece until it's done.
