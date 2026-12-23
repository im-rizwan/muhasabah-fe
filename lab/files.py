"""Looks through every file of the app for something it was told to keep: as text, as UTF-16, as base64 and as hex."""
import base64, sys
from pathlib import Path
MARK = b'LEAKMARKzebra'
forms = {'text': MARK, 'utf-16': MARK.decode().encode('utf-16-le'), 'hex': MARK.hex().encode()}
for skip in range(3): forms[f'base64/{skip}'] = base64.b64encode(b'x' * skip + MARK)[4 if skip else 0:-4]
root, found, count, dbs = Path(sys.argv[1]), [], 0, []
for f in sorted(root.rglob('*')):
    if not f.is_file(): continue
    data = f.read_bytes(); count += 1
    if len(sys.argv) > 2 and f.name in sys.argv[2:]: continue
    for name, form in forms.items():
        if form in data: found.append(f'{f.relative_to(root)} as {name}')
    if f.suffix in ('.db', '.db-wal') or 'locked' in f.name or 'mmkv' in str(f): dbs.append(f'{f.relative_to(root)} {len(data)} {"READABLE HEADER" if data.startswith(b"SQLite format 3") else "locked"}')
print(('FAIL ' + '; '.join(found)) if found else f'PASS nothing readable in {count} files')
print('\n'.join('  ' + d for d in dbs))
