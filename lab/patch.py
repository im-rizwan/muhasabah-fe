"""The preview build only. Its records are in memory and nobody's vault is open, so what is kept beside them stands in a store of
its own here: the phone's, or the browser's. How the app itself keeps it is tested with its own code (ledger/__tests__/beside.test.ts)."""
import re
from pathlib import Path
p = Path('src/web-demo/demo-native.ts'); s = p.read_text(); a = "go.split('?')[0]"
assert a in s; p.write_text(s.replace(a, 'go.split(/[?#]/)[0]'))
p = Path('src/ledger/keep.ts'); s = p.read_text(); a = "    const { ledger } = this;\n    if (!ledger) return null;\n    return ledger.turn("
assert s.count(a) == 1
p.write_text("import { labStore } from './lab-store';\n" + s.replace(a, "    if (!this.ledger) { const now = change(labStore.get(name)); labStore.set(name, now); return now; }\n" + a))
Path('src/ledger/lab-store.ts').write_text('''import { Platform } from 'react-native';
import { createKeyValueStorage } from '@/services/kv-storage';
const web = Platform.OS === 'web';
const file = web ? null : createKeyValueStorage('lab-beside');
export const labStore = {
  get: (name: string): string | null => (web ? localStorage.getItem(name) : (file!.getString(name) ?? null)),
  set: (name: string, json: string | null) => (web ? (json === null ? localStorage.removeItem(name) : localStorage.setItem(name, json)) : json === null ? file!.remove(name) : file!.set(name, json)),
};
''')
p = Path('src/features/quran/ui/ReadingOffer.tsx'); s = p.read_text(); a = "keep.state((s) => s.standing === 'open')"
assert a in s; p.write_text(s.replace(a, "keep.state((s) => s.standing !== 'locked')"))
# No test build may ever reach the live server
p = Path('src/constants/config.ts'); s = p.read_text(); a = 'https://muhasabah-api.onrender.com'
assert a in s; p.write_text(s.replace(a, 'https://nowhere.invalid'))
