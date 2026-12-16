# 11 · Your lists


## Your lists  —  every /customization/* list with built-in items

One pattern for all ten lists (places, other prayers, dhikr, fasts, giving, study subjects, ways of studying, movement, food, fitrah).
Built in (isDefault true): shown with a lock, not tappable, never renamed or removed (the API would say 403).
Yours: tap to rename (PUT) or remove (DELETE). Remove shows a Toast with Undo; Undo adds it again.
In use (409 ITEM_IN_USE, details.usageCount): the sheet says so calmly with the count and still allows renaming. Every item has usageCount, which gives 'In 14 logs'.
Adding a name that's already there (yours or built in, ignoring case) is caught before sending; the API also returns 409.
The same Add sheet is reached from the + chip on every log screen, so items can be added where they're needed.
Skills and intentions have no built-ins and are managed under Growth.

YOUR LISTS · notes for the backend team
103 (Built 15 Dec, now in main: names are checked ignoring case against your items and the built-ins: 409.) Name uniqueness isn't documented. Can I add 'Subhanallah' when it's built in, or 'subhanallah' twice? Please return 409 or 422 for duplicates (ignoring case and spaces).
104 (Answered 15 Dec: deferred until hiding built-ins and archiving are designed.) CustomizationItem has isActive but no way to set it. People will want to hide built-ins they never use, and retire their own without losing history.
105 (Built 15 Dec, now in main: every list item has usageCount.) Lists don't say how many logs use an item, so the app can't say 'In 14 logs' or warn before a remove. Please add usageCount.
106 Renaming: logs point to the item by id, so old logs show the new name. Please confirm.
107 (Built 15 Dec, now in main: the 409 has code ITEM_IN_USE and details.usageCount.) The 409 body for remove isn't described. A count of logs using it would let the app explain.


## More states and pages


## Screens on this page

- **LS-Lists**: Settings › Your lists (390×1100) · [picture](../screens/12-your-lists/LS-Lists.png) · [source](../screens/12-your-lists/source/LS-Lists.dc.html)
- **LS-List-dhikr**: A list · built in and yours (390×1000) · [picture](../screens/12-your-lists/LS-List-dhikr.png) · [source](../screens/12-your-lists/source/LS-List-dhikr.dc.html)
- **LS-Item-edit**: One of yours · rename or remove (390×844) · [picture](../screens/12-your-lists/LS-Item-edit.png) · [source](../screens/12-your-lists/source/LS-Item-edit.dc.html)
- **LS-Item-removed**: Removed · toast with Undo (390×1000) · [picture](../screens/12-your-lists/LS-Item-removed.png) · [source](../screens/12-your-lists/source/LS-Item-removed.dc.html)
- **LS-Item-in-use**: In use · rename only (409) (390×844) · [picture](../screens/12-your-lists/LS-Item-in-use.png) · [source](../screens/12-your-lists/source/LS-Item-in-use.dc.html)
- **LS-Item-duplicate**: Name already in the list (390×844) · [picture](../screens/12-your-lists/LS-Item-duplicate.png) · [source](../screens/12-your-lists/source/LS-Item-duplicate.dc.html)
- **LS-List-places**: Places you pray (390×900) · [picture](../screens/12-your-lists/LS-List-places.png) · [source](../screens/12-your-lists/source/LS-List-places.dc.html)
- **LS-Loading**: Your lists · loading (390×1100) · [picture](../screens/12-your-lists/LS-Loading.png) · [source](../screens/12-your-lists/source/LS-Loading.dc.html)
