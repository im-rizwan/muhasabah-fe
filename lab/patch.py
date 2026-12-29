"""The app as it is, but for the lab's address, and codes that live 90 seconds and can be sent again after 5."""
from pathlib import Path
p = Path('src/hooks/useCodeTimer.ts'); s = p.read_text()
for a, b in (('CODE_LIFETIME_MS = 10 * 60 * 1000', 'CODE_LIFETIME_MS = 90 * 1000'), ('RESEND_COOLDOWN_MS = 60 * 1000', 'RESEND_COOLDOWN_MS = 5 * 1000')):
    assert a in s; s = s.replace(a, b)
p.write_text(s); Path('.env.production.local').write_text('EXPO_PUBLIC_API_URL=http://localhost:3611/api/v1\n')
# The simulator covers a field for a new password with Apple's offer of a strong one, and types nothing
p = Path('src/components/ui/PasswordField.tsx'); s = p.read_text(); a = "isNew ? 'newPassword' : 'password'"; assert a in s
p.write_text(s.replace(a, "isNew ? 'none' : 'password'").replace('autoComplete={autoComplete}', "autoComplete={isNew ? 'off' : autoComplete}"))
# No live address anywhere in what is built
p = Path('src/constants/config.ts'); s = p.read_text(); a = 'https://muhasabah-api.onrender.com/api/v1'; assert a in s; p.write_text(s.replace(a, 'http://localhost:3611/api/v1'))
