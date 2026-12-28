"""The app as it is, but for the lab's address, and codes that live 90 seconds and can be sent again after 5."""
from pathlib import Path
p = Path('src/hooks/useCodeTimer.ts'); s = p.read_text()
for a, b in (('CODE_LIFETIME_MS = 10 * 60 * 1000', 'CODE_LIFETIME_MS = 90 * 1000'), ('RESEND_COOLDOWN_MS = 60 * 1000', 'RESEND_COOLDOWN_MS = 5 * 1000')):
    assert a in s; s = s.replace(a, b)
p.write_text(s); Path('.env.production.local').write_text('EXPO_PUBLIC_API_URL=http://localhost:3611/api/v1\n')
