# ReflectionField

The heart of the app: a private, generous writing space under a serif prompt.

**Provide:** `prompt` (one question in `title-2` serif), optional `hint`, `privacyNote` (defaults to "Only you can see this."), `status` (the autosave caption, "Saved just now", shown at the end of the privacy line), and textarea props (`value`, `onChange`, `placeholder`). The field fills its container; the screen sets the `reading-max` measure.

**Prompts** are open, warm and answerable in a sentence: "What are you grateful for this evening?", "Where did you feel close to Allah today?", "What would you like to do differently tomorrow?" Never "Why did you fail to…" and never a quiz.

**Do**
- Write in `body-lg` at the `reading-max` measure; autosave silently and show "Saved" as a caption, not a toast.
- Keep the privacy line visible whenever a person is writing.
- Allow skipping. A blank reflection is fine.

**Don't**
- Don't count words, show character limits or score reflections.
- Don't run analysis on reflection text without explicit, revocable consent.

**Platforms:** on phones the field fills the screen in a pushed view with the keyboard; iOS shows a Done accessory, Android keeps the system back gesture as "save and close". On web it sits in the reading column with plenty of `canvas` around it.
