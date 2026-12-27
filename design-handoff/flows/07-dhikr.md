# 6 · Dhikr


## Dhikr  —  /tracking/dhikr, /customization/dhikr-types

Worship › Dhikr is a counter that saves as a log.
Chips = GET /customization/dhikr-types (defaults, then your own; 'Add' = POST). The counter shows arabicText where an item has it.
The whole circle is the button (light haptic each tap, a slightly stronger one each time the circle is full). One point for each count, as many as the number chosen under it (33, 100, 1,000 or any other), fills around the edge, then starts again; past a hundred it goes round in hundreds and a small ring inside keeps them. The caption says how far it goes ("of 100"), then counts rounds in words. No sound, and it can always be counted past the number.
Save = POST {dhikrTypeId, count, date: today}; the counter goes back to 0, the day's list updates, Toast with Undo. 'Start again' clears the count without saving.
Type a number: for a tasbih or fingers; presets 33 / 100 / 1000; any day; at most 100,000.
A count left unsaved is kept on the device if the app closes.
The circle is the screen's one ambient element; nothing else moves.

DHIKR API · notes for the backend team
70 (Built 15 Dec, now in main: dhikr-types have arabicText, filled for the built-ins and empty for your own. No transliteration yet.) dhikr-types are names only. The counter wants the Arabic text (and optionally a transliteration) for each default. Add arabic and transliteration fields to CustomizationItem, or a separate defaults reference.
71 (Answered 15 Dec: GET /tracking/summary?date= returns the day's dhikr logs; the app adds them up per type.) Two saves of the same dhikr on one day make two rows. Fine, but Today wants a total per type per day; a summary would save adding them up on the device.
72 (Built 15 Dec, now in main: count is capped at 100,000 (422).) No upper limit on count. Consider a sanity cap (say 100,000) with 422, to catch a stuck tap or a typo.


## More states and pages


## Screens on this page

- **DK-Start**: Worship › Dhikr · before counting (390×1000) · [picture](../screens/07-dhikr/DK-Start.png) · [source](../screens/07-dhikr/source/DK-Start.dc.html)
- **DK-Counter**: Counting · 21 Istighfar (390×1000) · [picture](../screens/07-dhikr/DK-Counter.png) · [source](../screens/07-dhikr/source/DK-Counter.dc.html)
- **DK-Saved**: Saved · back to 0, toast with Undo (390×1000) · [picture](../screens/07-dhikr/DK-Saved.png) · [source](../screens/07-dhikr/source/DK-Saved.dc.html)
- **DK-Number**: Type a number · tasbih or fingers (390×844) · [picture](../screens/07-dhikr/DK-Number.png) · [source](../screens/07-dhikr/source/DK-Number.dc.html)
- **DK-Add-type**: Add a dhikr · POST dhikr-types (390×844) · [picture](../screens/07-dhikr/DK-Add-type.png) · [source](../screens/07-dhikr/source/DK-Add-type.dc.html)
- **DK-Edit**: Edit a dhikr log (390×844) · [picture](../screens/07-dhikr/DK-Edit.png) · [source](../screens/07-dhikr/source/DK-Edit.dc.html)
- **DK-Number-error**: Type a number · zero (390×844) · [picture](../screens/07-dhikr/DK-Number-error.png) · [source](../screens/07-dhikr/source/DK-Number-error.dc.html)
- **DK-Loading**: Worship › Dhikr · loading (390×1000) · [picture](../screens/07-dhikr/DK-Loading.png) · [source](../screens/07-dhikr/source/DK-Loading.dc.html)
- **DK-Offline**: Dhikr · saved offline (390×1000) · [picture](../screens/07-dhikr/DK-Offline.png) · [source](../screens/07-dhikr/source/DK-Offline.dc.html)
