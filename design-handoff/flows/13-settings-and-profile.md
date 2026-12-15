# 12 · Settings and profile


## Settings and profile  —  GET and PUT /users/profile

Settings opens from the family button at the top of every tab. Its rows lead to: Profile (here), Account (the existing account screens), Prayer times (section 2), Places you pray and the other lists (section 11), Connection (section 13).
Profile = GET then PUT /users/profile {displayName, age, city, country, latitude, longitude}. Same fields and checks as the onboarding profile step.
Name: letters in any script, spaces, hyphens and apostrophes, 2 to 50. Age optional, 6 to 120.
Changing city warns that prayer times will follow the new city from today; past logs don't change. The phone looks up the new city's coordinates and sends them in the same PUT, so old coordinates never stay with a new city.
Saved = Toast, no Undo (Save is deliberate).

PROFILE · notes for the backend team
100 (Fixed in the backend on 14 Dec, 22:47: the profile now returns all of these.) The User schema returned by GET and PUT /users/profile has firstName and lastName, but not displayName, age, city, country, latitude or longitude, which PUT accepts. Please return what can be saved.
101 (Built 15 Dec, now in main: new coordinates drop the cached prayer times, so today's times follow the new place; the config uses the profile location.) Does saving a new city or coordinates move the prayer-times config too, or does the app need to call /prayer-times/config as well? (Related to note 49.)
102 (Built 15 Dec, now in main: a city or country change without coordinates clears the old coordinates and time zone.) (The app now always sends fresh coordinates with a new city, decided 15 Dec.) If only city changes, are the old latitude and longitude kept? They'd then point at the wrong city. Suggest clearing or re-geocoding them.


## More states and pages


## Screens on this page

- **ST-Settings**: Settings (390×1000) · [picture](../screens/13-settings-and-profile/ST-Settings.png) · [source](../screens/13-settings-and-profile/source/ST-Settings.dc.html)
- **PR-Profile**: Profile (390×844) · [picture](../screens/13-settings-and-profile/PR-Profile.png) · [source](../screens/13-settings-and-profile/source/PR-Profile.dc.html)
- **PR-Profile-errors**: Profile · checks (390×900) · [picture](../screens/13-settings-and-profile/PR-Profile-errors.png) · [source](../screens/13-settings-and-profile/source/PR-Profile-errors.dc.html)
- **PR-Profile-moved**: Profile · city changed (390×1000) · [picture](../screens/13-settings-and-profile/PR-Profile-moved.png) · [source](../screens/13-settings-and-profile/source/PR-Profile-moved.dc.html)
- **PR-Profile-saved**: Profile saved (390×844) · [picture](../screens/13-settings-and-profile/PR-Profile-saved.png) · [source](../screens/13-settings-and-profile/source/PR-Profile-saved.dc.html)
- **PR-Loading**: Profile · loading (390×844) · [picture](../screens/13-settings-and-profile/PR-Loading.png) · [source](../screens/13-settings-and-profile/source/PR-Loading.dc.html)
- **PR-Offline**: Profile · saved offline (390×844) · [picture](../screens/13-settings-and-profile/PR-Offline.png) · [source](../screens/13-settings-and-profile/source/PR-Offline.dc.html)
