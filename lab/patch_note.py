"""The preview build only, in the folder it is run in: a note that is closed brings the next week a moment later, with the app still open."""
import re
from pathlib import Path
def swap(f, a, b):
    p = Path(f); s = p.read_text(); assert s.count(a) >= 1, (f, a); p.write_text(s.replace(a, b, 1))
swap('src/web-demo/demo-native.ts', "go.split('?')[0]", 'go.split(/[?#]/)[0]')
# No live address anywhere in what is built
swap('src/constants/config.ts', 'https://muhasabah-api.onrender.com/api/v1', 'http://localhost:3611/api/v1')
swap('src/web-demo/demo-core.ts', '  const offset = new RealDate', '  let offset = new RealDate')
swap('src/web-demo/demo-core.ts', '  globalThis.Date = DemoDate as DateConstructor;', '  (globalThis as { __labWeek?: () => void }).__labWeek = () => void (offset += 7 * 86400000);\n  if (at === "15:51") setInterval(() => (offset += 7 * 86400000), 75000);\n  globalThis.Date = DemoDate as DateConstructor;')
swap('src/features/shared/closed-notes.ts', 'export function closeNote(id: string, day: Day | null): void {\n', 'export function closeNote(id: string, day: Day | null): void {\n  setTimeout(() => (globalThis as { __labWeek?: () => void }).__labWeek?.(), 2500);\n')
# An emulator is slower than a phone: the next note is there only after the last one has closed up. So here the closing takes longer, in both versions alike
p = Path('src/components/ui/NoteStrip.tsx'); s = p.read_text(); assert s.count('theme.duration.base') == 2; p.write_text(s.replace('theme.duration.base', '2500'))
