"""Only for the lab's build: a limit's minutes pass in seconds (15 min = 3 min)."""
from pathlib import Path
def sub(p, a, b):
    s = Path(p).read_text(); assert a in s, (p, a); Path(p).write_text(s.replace(a, b, 1))
K = 'modules/pause/android/src/main/java/com/muhasabah/pause/'
sub('src/features/pause/plan.ts', '[id, minutes * MINUTE]', '[id, minutes * 12 * SECOND]')
sub(K + 'PauseRules.kt', 'const val WARN_MS = 5 * MINUTE', 'const val WARN_MS = 25_000L')
sub(K + 'PauseActivity.kt', 'FINISH_MS = 2 * 60_000L', 'FINISH_MS = 30_000L')
