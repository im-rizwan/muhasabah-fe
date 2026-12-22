"""The preview build's fake server, in every process (the one an answer starts too), on the device's own clock, saying what it is sent."""
from pathlib import Path
def sub(p, a, b):
    s = Path(p).read_text(); assert a in s, (p, a); Path(p).write_text(s.replace(a, b, 1))
sub('index.ts', "import '@/features/reminders/background';", "import '@/web-demo/install';\nimport '@/features/reminders/background';")
sub('src/web-demo/demo-core.ts', '  pinClock(state);\n', '  void pinClock;\n')
sub('src/web-demo/world.ts', "    if (data === null && method === 'DELETE')", "    if (method !== 'GET') {\n      const line = `${method} ${url} ${JSON.stringify(body)}`;\n      if (Platform.OS === 'ios') Settings.set({ lab: `${Settings.get('lab') ?? ''}${line}\\n` });\n      else console.log(`[lab] ${line}`);\n    }\n    if (data === null && method === 'DELETE')")
sub('src/web-demo/world.ts', '/**', "import { Platform, Settings } from 'react-native';\n/**")
