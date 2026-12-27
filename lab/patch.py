"""Only for the lab's build: the device's own clock, and made-up figures when the address says sample=1."""
from pathlib import Path
def sub(p, a, b):
    s = Path(p).read_text(); assert a in s, (p, a); Path(p).write_text(s.replace(a, b, 1))
sub('src/web-demo/demo-core.ts', '  pinClock(state);\n', '  void pinClock;\n')
P = 'src/features/pause/phone.ts'
sub(P, "const DAYS = 7;", """const DAYS = 7;
const lab = { on: false };
Linking.addEventListener('url', ({ url }) => { lab.on = url.includes('sample=1'); });
const IDS = [['com.instagram.android', 'Instagram', 'social', 194], ['com.google.android.youtube', 'YouTube', 'video', 71], ['com.whatsapp', 'WhatsApp', 'social', 48], ['com.android.chrome', 'Chrome', '', 35], ['com.google.android.apps.maps', 'Maps', '', 18]] as const;
const WAVE = [0.9, 1.15, 0.8, 1.1, 1, 1.05, 0.55];
const sampleDays = () => JSON.stringify(WAVE.map((w, i) => { const d = new Date(); d.setDate(d.getDate() - 6 + i); return { day: d.toISOString().slice(0, 10), apps: Object.fromEntries(IDS.map(([id, , , m]) => [id, Math.round(m * w)])) }; }));
const sampleApps = () => JSON.stringify(IDS.map(([id, name, kind]) => ({ id, name, kind, canPause: true })));""")
sub(P, "import { AppState } from 'react-native';", "import { AppState, Linking } from 'react-native';")
sub(P, "native.use(DAYS), native.apps()", "lab.on ? sampleDays() : native.use(DAYS), lab.on ? sampleApps() : native.apps()")
# The switch drawn against its word: the address says which way is tried (try=old, rest or seen)
F = 'src/components/motion/useInFront.ts'
sub(F, "import { AppState } from 'react-native';", """import { AppState, Linking } from 'react-native';
export const labTry = { way: '' };
Linking.addEventListener('url', ({ url }) => { const way = /try=(\\w+)/.exec(url)?.[1]; if (way) labTry.way = way; });""")
sub(F, "setInFront(state !== 'background')", "setInFront(state !== 'background' || labTry.way === 'old')")
S = 'src/features/pause/ui/PauseScreen.tsx'
sub(S, "import { averageOf,", "import { labTry } from '@/components/motion/useInFront';\nimport { averageOf,")
sub(S, "setTimeout(openOver, SEEN_MS)", "(labTry.way === 'old' || labTry.way === 'rest' ? openOver() : setTimeout(openOver, SEEN_MS))")
