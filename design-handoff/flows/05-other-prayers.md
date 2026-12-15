# 4 · Other prayers


## Other prayers  —  /tracking/prayers/other, /customization/other-prayer-types

Entry: Worship › Salah › 'Log another prayer' (for the chosen day), or a logged row to edit.
Sheet: type Chips from GET /customization/other-prayer-types (defaults first, then your own), 'Add a type' at the end.
Rakahs stepper 1–12. Required when the type has requiresRakahCount (the API returns 400 RAKAHS_REQUIRED without it); otherwise an optional 'Add'.
Save = POST {otherPrayerTypeId, rakahs, date, notes}; Toast 'Witr logged' with Undo. Edit = PUT; 'Clear this log' = DELETE.
Add a type = POST {name, requiresRakahCount}; it's chosen straight away.
Empty: the list keeps only 'Log another prayer', with a footer naming the defaults.

OTHER PRAYERS API · notes for the backend team
59 (Built 15 Dec, now in main: rakahs can be 1 to 12.) rakahs minimum is 2, but Witr is often prayed as 1 rakah (and some count Witr separately from Shaf'). Allow 1–12, or Witr can't be logged honestly.
60 (Built 15 Dec, now in main: a type with requiresRakahCount and no rakahs gets 400 RAKAHS_REQUIRED.) If requiresRakahCount is true, the API still accepts a log without rakahs. Enforce it (422), or say it's only a hint for the app.
61 (Built 15 Dec, now in main: the seed now has this canvas's defaults.) Same as 51: other-prayer-types has the CustomizationItem shape documented, but the defaults list itself (names, order) isn't. The design assumes Sunnah, Witr, Duha, Tahajjud, Istikhara.
62 (Later, not in the first release: one Sunnah type for now.) 'Sunnah' is one type for all the rawatib. People may want Sunnah before Fajr, after Dhuhr and so on. Consider a linked prayerName field, or ship them as separate defaults.


## More states and pages


## Screens on this page

- **OP-Empty**: Worship › Salah · no other prayers yet (390×1000) · [picture](../screens/05-other-prayers/OP-Empty.png) · [source](../screens/05-other-prayers/source/OP-Empty.dc.html)
- **OP-Log**: Log another prayer · Witr, 3 rakahs (390×844) · [picture](../screens/05-other-prayers/OP-Log.png) · [source](../screens/05-other-prayers/source/OP-Log.dc.html)
- **OP-Log-optional**: A type without rakah count (390×844) · [picture](../screens/05-other-prayers/OP-Log-optional.png) · [source](../screens/05-other-prayers/source/OP-Log-optional.dc.html)
- **OP-Add-type**: Add a type · POST other-prayer-types (390×844) · [picture](../screens/05-other-prayers/OP-Add-type.png) · [source](../screens/05-other-prayers/source/OP-Add-type.dc.html)
- **OP-Edit**: Edit a logged prayer (390×844) · [picture](../screens/05-other-prayers/OP-Edit.png) · [source](../screens/05-other-prayers/source/OP-Edit.dc.html)
- **OP-Logged**: Other prayer logged (390×1000) · [picture](../screens/05-other-prayers/OP-Logged.png) · [source](../screens/05-other-prayers/source/OP-Logged.dc.html)
- **OP-Offline**: Other prayer · saved offline (390×1000) · [picture](../screens/05-other-prayers/OP-Offline.png) · [source](../screens/05-other-prayers/source/OP-Offline.dc.html)
- **OP-Loading**: Worship › Salah day · loading (390×1000) · [picture](../screens/05-other-prayers/OP-Loading.png) · [source](../screens/05-other-prayers/source/OP-Loading.dc.html)
