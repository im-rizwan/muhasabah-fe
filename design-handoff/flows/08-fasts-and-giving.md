# 7 · Fasts and giving


## Fasts and giving  —  /tracking/fasting, /tracking/charity, their types

Worship now has five parts: Salah, Quran, Dhikr, Fasts, Giving. Earlier Worship screens were updated to match.
Fasts: GET /tracking/fasting by month for the list, cumulative counts only (this month, this year). No streaks, no 'missed' days, no calendar of gaps.
Log a fast = POST {fastingTypeId, date, notes}. Chips are GET /customization/fasting-types; Add = POST a custom type. Any day in the past year can be chosen (the API refuses older dates), with no 'late' marker.
Opening a row = the same sheet with Save changes (PUT) and Clear this log (DELETE, with Undo).
If a fast already exists on that day (GET with startDate = endDate = that day), the sheet says so gently and lets them open it or log a second one.
Today's Fast tile opens this same sheet.

FASTS AND GIVING · notes for the backend team
73 (Answered 15 Dec: allowed, no 409; the app keeps its soft warning.) Nothing stops two fasts on the same day. The app warns softly, but please say whether that's allowed, or return 409 for the same type on the same day.
74 (Answered 15 Dec: make-up is logged with the type Making up a Ramadan fast. Counting what is still owed is deferred until it is designed.) Make-up (qada) fasts: no way to record how many are still owed, so the app can't show what's left. Is that planned (on the profile, or a field on the fasting type)?
75 (Answered 15 Dec: deferred until it is designed; notes hold it for now.) A fast can't be marked as broken or cut short (illness, travel). Only notes can hold it. Is a status planned?
76 (Answered 15 Dec: no Hijri dates on the server; the app works them out on the phone (same as note 115). A local one-day adjustment is later.) No Hijri dates anywhere in the API. Ramadan, Arafah, Ashura and the white days depend on local moon sighting. The app needs a Hijri calendar reference with a local adjustment of a day either way.
77 (Answered 15 Dec: charity has no amount in the API.) Charity has no amount. The design treats that as intended and says so on screen. Please confirm it stays that way; if amounts come later, they should be optional and private.
78 (Built 15 Dec, now in main: the seed now has this canvas's fasting and giving defaults.) Default fasting and charity types aren't listed in the doc (same as note 61). The chips here are a proposal.


## Giving

Giving maps to /tracking/charity. Called Giving in the app because it covers time and kind words, not only money.
There is no amount field, and the design treats that as the point: a privacy line on the screen says so.
Log giving = POST {charityTypeId, date, notes}; chips from GET /customization/charity-types; Add = POST.
Same edit and clear pattern as fasts. Counts are cumulative acts, never sums of money.


## More states and pages


## Screens on this page

- **FC-Fasts**: Worship › Fasts (390×1000) · [picture](../screens/08-fasts-and-giving/FC-Fasts.png) · [source](../screens/08-fasts-and-giving/source/FC-Fasts.dc.html)
- **FC-Log-fast**: Log a fast (390×844) · [picture](../screens/08-fasts-and-giving/FC-Log-fast.png) · [source](../screens/08-fasts-and-giving/source/FC-Log-fast.dc.html)
- **FC-Fast-logged**: Fast logged · toast with Undo (390×1000) · [picture](../screens/08-fasts-and-giving/FC-Fast-logged.png) · [source](../screens/08-fasts-and-giving/source/FC-Fast-logged.dc.html)
- **FC-Fast-edit**: A fast opened from the list · edit or clear (390×844) · [picture](../screens/08-fasts-and-giving/FC-Fast-edit.png) · [source](../screens/08-fasts-and-giving/source/FC-Fast-edit.dc.html)
- **FC-Fast-same-day**: Already a fast on that day (390×844) · [picture](../screens/08-fasts-and-giving/FC-Fast-same-day.png) · [source](../screens/08-fasts-and-giving/source/FC-Fast-same-day.dc.html)
- **FC-Fasts-empty**: Fasts · nothing yet (390×844) · [picture](../screens/08-fasts-and-giving/FC-Fasts-empty.png) · [source](../screens/08-fasts-and-giving/source/FC-Fasts-empty.dc.html)
- **FC-Giving**: Worship › Giving (390×1000) · [picture](../screens/08-fasts-and-giving/FC-Giving.png) · [source](../screens/08-fasts-and-giving/source/FC-Giving.dc.html)
- **FC-Log-giving**: Log giving (390×844) · [picture](../screens/08-fasts-and-giving/FC-Log-giving.png) · [source](../screens/08-fasts-and-giving/source/FC-Log-giving.dc.html)
- **FC-Giving-empty**: Giving · nothing yet (390×844) · [picture](../screens/08-fasts-and-giving/FC-Giving-empty.png) · [source](../screens/08-fasts-and-giving/source/FC-Giving-empty.dc.html)
- **FC-Giving-edit**: Edit a giving log (390×844) · [picture](../screens/08-fasts-and-giving/FC-Giving-edit.png) · [source](../screens/08-fasts-and-giving/source/FC-Giving-edit.dc.html)
- **XX-Day-picker**: Choose a day (used by every log) (390×844) · [picture](../screens/08-fasts-and-giving/XX-Day-picker.png) · [source](../screens/08-fasts-and-giving/source/XX-Day-picker.dc.html)
- **FC-Fasts-loading**: Worship › Fasts · loading (390×1000) · [picture](../screens/08-fasts-and-giving/FC-Fasts-loading.png) · [source](../screens/08-fasts-and-giving/source/FC-Fasts-loading.dc.html)
- **FC-Giving-loading**: Worship › Giving · loading (390×1000) · [picture](../screens/08-fasts-and-giving/FC-Giving-loading.png) · [source](../screens/08-fasts-and-giving/source/FC-Giving-loading.dc.html)
- **FC-Offline**: Fasts · saved offline (390×1000) · [picture](../screens/08-fasts-and-giving/FC-Offline.png) · [source](../screens/08-fasts-and-giving/source/FC-Offline.dc.html)
