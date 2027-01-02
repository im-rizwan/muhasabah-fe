"""For the simulator only: the app opens on the Screen time page without an account, and knows no live server."""
from pathlib import Path


def change(file, before, after):
    p = Path(file)
    s = p.read_text()
    assert s.count(before) == 1, f'{file}: {s.count(before)} times {before}'
    p.write_text(s.replace(before, after))


change('src/constants/config.ts', "'https://muhasabah-api.onrender.com/api/v1'", "'http://127.0.0.1:8099/v1'")
change('src/app/_layout.tsx', '  useNoPauseSignedOut();\n', "  useNoPauseSignedOut();\n  useEffect(() => {\n    setTimeout(() => labRouter.navigate('/lab' as never), 4000);\n  }, []);\n")
p = Path('src/app/_layout.tsx')
p.write_text("import { router as labRouter } from 'expo-router';\n" + p.read_text())
Path('src/app/lab.tsx').write_text("""import { useEffect, useState } from 'react';
import { DEFAULTS, usePauseSettings } from '@/features/pause/settings';
import { Tell } from '@/features/pause/Tell';
import { PauseScreen } from '@/features/pause/ui/PauseScreen';
import { apple } from '../../modules/pause/iphone';
export default function Lab() {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    void (async () => {
      const ids = ((await apple?.status()) ?? { chosen: [] }).chosen.map((c) => c.id);
      usePauseSettings.setState({ userId: 'lab', settings: { ...DEFAULTS, offer: 'verse', on: ids.length > 0, apps: Object.fromEntries(ids.map((id) => [id, ''])) } });
      setReady(true);
    })();
  }, []);
  if (!ready) return null;
  return (
    <>
      <Tell known={null} />
      <PauseScreen />
    </>
  );
}
""")
