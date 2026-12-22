# Stepper

Changes a count or an amount one step at a time: verses read, rakahs, minutes of study, a prayer time adjustment.

**Provide:** `label` (what is counted; also the accessible name), `value` + `onChange` or `defaultValue`, `step` (1 default), `min` (0 default), `max`, `unit` (spoken: "minute"), `suffix` (shown: "min"), `lessWord` / `moreWord` (button names, "fewer" / "more" by default; "earlier" / "later" for times), `typed` (the number is also a field, on a hairline: press it and type), `signed` (shows + and − for an offset, tinted once it isn't zero), `disabled`.

**Behaviour:** 48px − and + buttons either side of the value. A button turns off at `min` or `max`. The value is read out when it changes.

**Do**
- Pick a step that matches how people think: 1 verse, 15 minutes of study, 5 minutes of exercise.
- Set `typed` when big jumps are common (verses, minutes, steps). No second sheet to type a number in. The amount follows each digit and never passes `max`.

**Don't**
- Don't use for a 1 to 5 score (use Rating) or for a choice between words (use SegmentedControl).
