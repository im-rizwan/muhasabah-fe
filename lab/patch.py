"""Only for the lab's build of the ideas: the minutes to be told after are 6 seconds each, and what needs Muhasabah's Today stands on the trial's page."""
from pathlib import Path
def sub(p, a, b):
    s = Path(p).read_text(); assert s.count(a) == 1, (p, a); Path(p).write_text(s.replace(a, b))
sub('modules/pause/android/src/main/java/com/muhasabah/pause/PauseActivity.kt', 'now + tellAfter * PauseRules.MINUTE', 'now + tellAfter * 6_000L')
sub('src/trial/index.tsx', '<PauseBody alone />', '<EveningLine now={now} />\n      <PauseBody />')
sub('src/trial/index.tsx', 'const day = localDay(useNow());', 'const now = useNow();\n  const day = localDay(now);')
sub('src/trial/index.tsx', "import { PauseBody }", "import { EveningLine } from '@/features/pause/ui/EveningLine';\nimport { PauseBody }")
sub('src/trial-app/place.ts', 'instead: {} }', "instead: { [day]: ['Walk, 20 minutes'] } }")
sub('src/features/pause/words.ts', "page: 'muhasabah:///today'", "page: 'pausetrial:///'")
