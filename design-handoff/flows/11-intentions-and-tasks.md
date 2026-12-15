# 10 · Intentions and tasks


## Intentions and tasks  —  /customization/intentions, /tracking/intentions, /tracking/tasks

Three things, kept apart in the API and together on screen:
1. An intention (customization/intentions): a niyyah in their own words. No defaults.
2. Holding an intention (tracking/intentions): {intentionId, startDate, endDate, date, notes}. Chips Today / This week / This month / Pick dates fill start and end. 'Holding now' = GET /tracking/intentions?startDate=today&endDate=today (holds whose range includes today), the same ones Today shows as 'Holding this week'.
3. Tasks (tracking/tasks): {title, date, intentionId?, taskPriorityId?, taskStatusId?, notes}. Status and importance come from /reference/task-statuses and task-priorities. API values: NOT_STARTED = To do, IN_PROGRESS = Doing, COMPLETED = Done (the finished one); LOW = Low, MEDIUM = Normal, HIGH = High. A task saved with no status has none: send NOT_STARTED.
Marking done = PUT taskStatusId with a Toast and Undo; no confetti, no count of what's left undone.
Tasks on other days = the list by date with startDate/endDate.
Intentions in use can't be removed (409): reword, or show what's linked.

INTENTIONS AND TASKS · notes for the backend team
93 Task statuses and priorities have no schema or listed values. The design assumes To do, Doing, Done and Low, Normal, High. Please confirm, and say which status counts as finished.
94 (Answered 15 Dec: date (required) is the day the hold was logged; startDate and endDate are optional. With no startDate the hold covers its date; a startDate with no endDate runs until it's changed (note 96).) tracking/intentions has both date and startDate/endDate, and start and end are optional. What does date mean when there's a range? Suggest: require startDate, make endDate optional for 'until I change it', drop date or say what it's for.
95 No check that endDate is on or after startDate. Please 422.
96 (Built 15 Dec, now in main: with startDate and endDate, GET /tracking/intentions keeps every hold whose range overlaps them, so startDate=endDate=today lists what is held now.) There's no way to ask for 'intentions held today' (overlapping ranges). startDate/endDate filters on GET seem to filter on date only. Please add a filter for ranges that include a day.
97 A task with no taskStatusId: what's its status? Please default it to To do.
98 (Later, not in the first release: one date, no due time or repeat.) Tasks have one date only, no due time and no repeat. Fine for now; say if repeats are planned.
99 (Built 15 Dec: intentions come back with usageCount (tasks and holds that use it).) GET /customization/intentions has no counts of tasks or holds, so the list needs extra calls (same as note 83).


## More states and pages


## Screens on this page

- **IN-Intentions**: Growth › Intentions · holding now and tasks (390×1300) · [picture](../screens/11-intentions-and-tasks/IN-Intentions.png) · [source](../screens/11-intentions-and-tasks/source/IN-Intentions.dc.html)
- **IN-Hold**: Hold an intention (390×1100) · [picture](../screens/11-intentions-and-tasks/IN-Hold.png) · [source](../screens/11-intentions-and-tasks/source/IN-Hold.dc.html)
- **IN-New-intention**: Write a new intention (390×844) · [picture](../screens/11-intentions-and-tasks/IN-New-intention.png) · [source](../screens/11-intentions-and-tasks/source/IN-New-intention.dc.html)
- **IN-Task-add**: Add a task (390×1000) · [picture](../screens/11-intentions-and-tasks/IN-Task-add.png) · [source](../screens/11-intentions-and-tasks/source/IN-Task-add.dc.html)
- **IN-Task-detail**: A task, opened · status, edit, clear (390×1100) · [picture](../screens/11-intentions-and-tasks/IN-Task-detail.png) · [source](../screens/11-intentions-and-tasks/source/IN-Task-detail.dc.html)
- **IN-Task-done**: Task marked done · toast with Undo (390×1300) · [picture](../screens/11-intentions-and-tasks/IN-Task-done.png) · [source](../screens/11-intentions-and-tasks/source/IN-Task-done.dc.html)
- **IN-All-intentions**: All your intentions (390×844) · [picture](../screens/11-intentions-and-tasks/IN-All-intentions.png) · [source](../screens/11-intentions-and-tasks/source/IN-All-intentions.dc.html)
- **IN-Intention-cant-remove**: Can't remove · in use (409) (390×844) · [picture](../screens/11-intentions-and-tasks/IN-Intention-cant-remove.png) · [source](../screens/11-intentions-and-tasks/source/IN-Intention-cant-remove.dc.html)
- **IN-Empty**: Intentions · nothing yet (390×844) · [picture](../screens/11-intentions-and-tasks/IN-Empty.png) · [source](../screens/11-intentions-and-tasks/source/IN-Empty.dc.html)
- **IN-Hold-edit**: Edit a held intention (390×1100) · [picture](../screens/11-intentions-and-tasks/IN-Hold-edit.png) · [source](../screens/11-intentions-and-tasks/source/IN-Hold-edit.dc.html)
- **IN-Task-error**: Add a task · no name (390×1000) · [picture](../screens/11-intentions-and-tasks/IN-Task-error.png) · [source](../screens/11-intentions-and-tasks/source/IN-Task-error.dc.html)
- **IN-Intention-error**: New intention · too short (390×844) · [picture](../screens/11-intentions-and-tasks/IN-Intention-error.png) · [source](../screens/11-intentions-and-tasks/source/IN-Intention-error.dc.html)
- **IN-Tasks-days**: Tasks on other days (390×1000) · [picture](../screens/11-intentions-and-tasks/IN-Tasks-days.png) · [source](../screens/11-intentions-and-tasks/source/IN-Tasks-days.dc.html)
- **IN-Loading**: Growth › Intentions · loading (390×1300) · [picture](../screens/11-intentions-and-tasks/IN-Loading.png) · [source](../screens/11-intentions-and-tasks/source/IN-Loading.dc.html)
- **IN-Offline**: Tasks · saved offline (390×1300) · [picture](../screens/11-intentions-and-tasks/IN-Offline.png) · [source](../screens/11-intentions-and-tasks/source/IN-Offline.dc.html)
