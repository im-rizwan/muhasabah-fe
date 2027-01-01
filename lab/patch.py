"""The preview build only.
  patch.py            one more set of data, 'before': someone whose Travel stood in place of the main routine, as an older app kept it
  patch.py old NEW    an older app's preview, with the records this one writes when two are on: NEW is this one's world.ts
"""
import re, sys
from pathlib import Path
p = Path('src/web-demo/world.ts'); s = p.read_text()
if sys.argv[1:2] == ['old']:
    new = Path(sys.argv[2]).read_text(); cut = lambda t: t[t.index('  private versions('):t.index('  // ---- Signing in')]
    s = s.replace(cut(s), cut(new))
else:
    for a, b in (("| 'week';", "| 'week' | 'before';"), ("'years', 'week'];", "'years', 'week', 'before'];"),
                 ("  // ---- Signing in", "  private travelling(at: number, travel: string, skin: string) {\n    const { today, ledger } = this;\n    ledger.calendar.set('me', { switches: [{ id: this.id('sw'), at, changed: at, version: skin, start: addDays(today, -9), end: addDays(today, 20) }, { id: this.id('sw'), at: at + 9, changed: at, version: travel, start: addDays(today, -6), end: addDays(today, 8) }], excused: [] });\n  }\n\n  // ---- Signing in"),
                 ("    ledger.calendar.set('me', {\n      switches: [\n", "    if (this.kind === 'before') return this.travelling(at, travel, skin);\n    ledger.calendar.set('me', {\n      switches: [\n")):
        assert s.count(a) == 1, a; s = s.replace(a, b)
p.write_text(s)
