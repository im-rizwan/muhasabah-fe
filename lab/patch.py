"""The app as it is, but for the lab's address and lab.ts beside it. The stand-in server counts 14 days from now."""
import shutil; from pathlib import Path
shutil.copy('lab/lab.ts', 'src/lab.ts')
p = Path('index.ts'); s = p.read_text(); a = "    require('expo-router/entry');\n  }\n} else"; assert a in s
p.write_text(s.replace(a, "    require('expo-router/entry');\n    require('@/lab');\n  }\n} else", 1))
Path('.env.production.local').write_text('EXPO_PUBLIC_API_URL=http://localhost:3611/api/v1\n')
