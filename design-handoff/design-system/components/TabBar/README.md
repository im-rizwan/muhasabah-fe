# TabBar

Top-level navigation on phones: up to five destinations, always labelled.

**Provide:** `items` (`[{ id, label, icon }]`, max 5), `value` + `onChange` or `defaultValue`, `platform` (`ios` · `android`).

**Destinations:** Today · Plan · Worship (Salah, Quran, dhikr, fasting and giving) · Rhythm (insights). Four tabs, and beside them Quick: a round `surface-raised` button of the bar's own height, `space-2` from it, with a bolt and its label. It opens a sheet and is never the selected item. What it holds, and where Growth and Find are: `flows/16-quick-and-find.md`. Reflect (journal) is hidden for the first release because the API has nothing for it yet. Settings and Family live behind the profile button in the top bar.

**Do**
- Keep labels visible at every text size; at the largest accessibility sizes, iOS shows the large-content viewer on long press.
- Keep the tab bar on every top-level screen; hide it only in focused flows (writing, a sheet).

**Don't**
- No badges or red dots on tabs. Nothing in the navigation should pull attention with urgency.

**Placement (the consumer provides it):**
- iOS: a floating capsule, `surface-raised` with a `line` border and `shadow-overlay`, inset `space-4` from the screen edges and 28px above the bottom (clear of the home indicator). The active tab sits in an `accent-soft` pill with `accent-ink` icon and label, the way iOS 26's floating tab bar highlights selection. Content scrolls beneath it, so give the scroll view about 112px of bottom padding.
- Android: the same floating capsule, so the family is one shape on every phone. It sits `space-4` above the gesture handle with content drawn edge to edge beneath it, uses an `accent` ripple at 12%, keeps 48dp targets and always-visible labels, and becomes a navigation rail at `bp-medium`. (Google's own default is a flush bar; Material 3's floating toolbars make this a sanctioned variation, chosen here for consistency with iOS.)
- iPhone on iOS 26 or later: Apple's native tab bar instead of this component, with the same tabs, labels and icons, and Quick as a fifth item that opens its sheet and never becomes the open tab, so the system's Liquid Glass material comes from the system (Platforms → iOS → Liquid Glass). Older iPhones keep the capsule.
- Web below `bp-medium`: the same capsule, `space-4` from the sides and `space-3` from the bottom, on the four tabs' own pages, with Quick beside it. From `bp-medium`, SideNav instead, which has room for Growth and Find as rows of their own.

Both bars split their width into equal slots, so icons line up on a regular rhythm whatever the label lengths. Three to five items; with three, the slots stay equal rather than spreading to the edges.

**Gliding:** A finger can glide along it: the pill goes with it, and the tab it is let go on opens.
