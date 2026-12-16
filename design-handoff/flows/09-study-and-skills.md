# 8 · Study and skills


## Study  —  /tracking/islamic-study, study subjects and modes

Growth is the third tab, with four parts: Study, Skills, Health, Intentions.
Study = Islamic study. Log = POST {subjectId, studyModeId, durationMins, date, notes}. Subject chips from islamic-study-subjects, How chips from study-modes; Add = POST a custom one.
Duration is a stepper in 15 minute steps (tap the number to type any amount); shown as '1 hr 30 min'.
Counts are cumulative time and subjects, no daily goal.
Rows open the same sheet with Save changes and Clear this log, as everywhere else.

STUDY AND SKILLS · notes for the backend team
79 The path is /tracking/skills, but the section map and other docs say skill-progress. Please settle one name.
80 (Built 15 Dec, now in main: a remove that is blocked returns 409 ITEM_IN_USE with details.usageCount. Archiving is deferred until it is designed.) A skill or topic with entries can't be deleted (409) and there's no archive. People will want to stop tracking a skill without losing its history. Suggest an archived flag, or delete with its entries after a confirm.
81 (Built 15 Dec: topic PATCH documents 409 for a name already used (ignoring case) and 422 for a name outside 2 to 100 characters.) Topic PATCH has no 409 or 422 in the doc, and no 403. Please document validation for name.
82 skillTopicId isn't checked to belong to skillId in the doc. Please confirm a mismatch returns 422.
83 (Built 15 Dec, now in main: skills and topics come back with usageCount (entries). latestProgress is not added.) The skills list doesn't include the latest progress or topic counts, so the list needs a call per skill. Please add latestProgress and topic counts to GET /customization/skills.
84 (Built 15 Dec, now in main: study durationMins is capped at 1440 (422).) durationMins has no upper limit. A cap (say 1440) with 422 would catch typos.
85 (Built 15 Dec, now in main: the seed now has this canvas's defaults.) Study subjects and modes defaults aren't listed (same as note 61).


## Skills  —  /customization/skills (+ topics), /tracking/skills

Skills have no defaults: the list is only what they add (POST skills, then POST topics).
Progress 0 to 100 is shown as five plain words, never as a percentage: Just starting 0, Finding my feet 25, Comfortable 50, Confident 75, Could teach it 100. That keeps it a self check, not a score.
Say how it's going = POST /tracking/skills {skillId, skillTopicId?, progress, date, notes}. The latest entry sets the word shown on the list.
Topics: isPending true = To learn, false = Covered. Tapping a topic opens a small sheet to change that, rename (PATCH) or remove (DELETE).
A skill or topic with entries can't be removed (409): the sheet says so calmly and offers to show those entries.
Tapping an entry under How it's gone opens GR-Skill-log-edit: the same sheet filled in, Save changes = PUT /tracking/skills/{id}, Clear this entry = DELETE with a Toast and Undo.


## More states and pages

States that work the same in every section:
Loading: the header and switcher stay; the content shows skeletons, then fades in.
Offline: logging still works; the toast says it was saved on this device and will sync.
Sync error: the same danger toast everywhere, with Retry. Drawn once per tab (Worship on the Quran page, Growth on the Health page).
Edit: every log opens in the same sheet it was made with, with Save changes and Clear this log.
Day picker: one sheet for every log (on the Fasts and giving page). Days ahead, and days more than a year back, can’t be picked (the API refuses them).


## Screens on this page

- **GR-Study**: Growth › Study (390×1000) · [picture](../screens/09-study-and-skills/GR-Study.png) · [source](../screens/09-study-and-skills/source/GR-Study.dc.html)
- **GR-Log-study**: Log study (390×1000) · [picture](../screens/09-study-and-skills/GR-Log-study.png) · [source](../screens/09-study-and-skills/source/GR-Log-study.dc.html)
- **GR-Study-logged**: Study logged · toast with Undo (390×1000) · [picture](../screens/09-study-and-skills/GR-Study-logged.png) · [source](../screens/09-study-and-skills/source/GR-Study-logged.dc.html)
- **GR-Study-empty**: Study · nothing yet (390×844) · [picture](../screens/09-study-and-skills/GR-Study-empty.png) · [source](../screens/09-study-and-skills/source/GR-Study-empty.dc.html)
- **GR-Skills**: Growth › Skills (390×844) · [picture](../screens/09-study-and-skills/GR-Skills.png) · [source](../screens/09-study-and-skills/source/GR-Skills.dc.html)
- **GR-Skill-detail**: A skill · topics and how it's gone (390×1300) · [picture](../screens/09-study-and-skills/GR-Skill-detail.png) · [source](../screens/09-study-and-skills/source/GR-Skill-detail.dc.html)
- **GR-Skill-log**: Say how it's going (390×1000) · [picture](../screens/09-study-and-skills/GR-Skill-log.png) · [source](../screens/09-study-and-skills/source/GR-Skill-log.dc.html)
- **GR-Skill-add**: Add a skill (390×1200) · [picture](../screens/09-study-and-skills/GR-Skill-add.png) · [source](../screens/09-study-and-skills/source/GR-Skill-add.dc.html)
- **GR-Skill-cant-remove**: Can't remove · it has entries (409) (390×844) · [picture](../screens/09-study-and-skills/GR-Skill-cant-remove.png) · [source](../screens/09-study-and-skills/source/GR-Skill-cant-remove.dc.html)
- **GR-Skills-empty**: Skills · nothing yet (390×844) · [picture](../screens/09-study-and-skills/GR-Skills-empty.png) · [source](../screens/09-study-and-skills/source/GR-Skills-empty.dc.html)
- **GR-Skill-log-edit**: GR-Skill-log-edit (390×1000) · [picture](../screens/09-study-and-skills/GR-Skill-log-edit.png) · [source](../screens/09-study-and-skills/source/GR-Skill-log-edit.dc.html)
- **GR-Study-edit**: Edit a study log (390×1000) · [picture](../screens/09-study-and-skills/GR-Study-edit.png) · [source](../screens/09-study-and-skills/source/GR-Study-edit.dc.html)
- **GR-Study-note-error**: Log study · note too long (390×1000) · [picture](../screens/09-study-and-skills/GR-Study-note-error.png) · [source](../screens/09-study-and-skills/source/GR-Study-note-error.dc.html)
- **GR-Skill-name-error**: Add a skill · name taken (390×1200) · [picture](../screens/09-study-and-skills/GR-Skill-name-error.png) · [source](../screens/09-study-and-skills/source/GR-Skill-name-error.dc.html)
- **GR-Topic**: A topic · status, rename, remove (390×844) · [picture](../screens/09-study-and-skills/GR-Topic.png) · [source](../screens/09-study-and-skills/source/GR-Topic.dc.html)
- **GR-Study-loading**: Growth › Study · loading (390×1000) · [picture](../screens/09-study-and-skills/GR-Study-loading.png) · [source](../screens/09-study-and-skills/source/GR-Study-loading.dc.html)
- **GR-Skills-loading**: Growth › Skills · loading (390×844) · [picture](../screens/09-study-and-skills/GR-Skills-loading.png) · [source](../screens/09-study-and-skills/source/GR-Skills-loading.dc.html)
- **GR-Offline**: Study · saved offline (390×1000) · [picture](../screens/09-study-and-skills/GR-Offline.png) · [source](../screens/09-study-and-skills/source/GR-Offline.dc.html)
