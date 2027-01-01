"""The app as it is, but for the lab's address and lab.ts beside it. The stand-in server counts 14 days from now."""
import shutil; from pathlib import Path
shutil.copy('lab/lab.ts', 'src/lab.ts')
p = Path('index.ts'); s = p.read_text(); a = "    require('expo-router/entry');\n  }\n} else"; assert a in s
p.write_text(s.replace(a, "    require('expo-router/entry');\n    require('@/lab');\n  }\n} else", 1))
Path('.env.production.local').write_text('EXPO_PUBLIC_API_URL=http://localhost:3611/api/v1\n')
# The simulator covers a field for a new password with Apple's offer of a strong one, and types nothing
p = Path('src/components/ui/PasswordField.tsx'); s = p.read_text(); a = "isNew ? 'newPassword' : 'password'"; assert a in s
p.write_text(s.replace(a, "isNew ? 'none' : 'password'").replace('autoComplete={autoComplete}', "autoComplete={isNew ? 'off' : autoComplete}"))
# No live address anywhere in what is built
p = Path('src/constants/config.ts'); s = p.read_text(); a = 'https://muhasabah-api.onrender.com/api/v1'; assert a in s; p.write_text(s.replace(a, 'http://localhost:3611/api/v1'))

# The plan is locked on the phone, so the lab keeps a readable copy of its own to look at. Only here, never in the app
def sub(p, a, b):
    s = Path(p).read_text(); assert a in s, (p, a); Path(p).write_text(s.replace(a, b, 1))
K = 'modules/reminders/android/src/main/java/com/muhasabah/reminders/ReminderStore.kt'
sub(K, '  private val prefs = context', '  private val lab = context.getSharedPreferences("lab.copy", Context.MODE_PRIVATE)\n  private val prefs = context')
sub(K, '      val locked = value?.let { ReminderLock.lock(PLAN, it.toString()) }\n', '      lab.edit().putString(PLAN, value?.toString()).commit()\n      val locked = value?.let { ReminderLock.lock(PLAN, it.toString()) }\n')
sub(K, '    val locked = ReminderLock.lock(STATE, state.json.toString())\n', '    lab.edit().putString(STATE, state.json.toString()).commit()\n    val locked = ReminderLock.lock(STATE, state.json.toString())\n')
sub('modules/reminders/ios/ReminderStore.swift', '  private static func write(_ value: JSON, _ name: String) -> Bool {\n', """  private static func write(_ value: JSON, _ name: String) -> Bool {
    let copies = folder.deletingLastPathComponent().appendingPathComponent("lab", isDirectory: true)
    try? FileManager.default.createDirectory(at: copies, withIntermediateDirectories: true)
    try? JSONSerialization.data(withJSONObject: value).write(to: copies.appendingPathComponent("\\(name).json"), options: .atomic)
""")
sub('src/features/shared/ScreenError.tsx', 'export function SignedInErrorBoundary({ retry }: ErrorBoundaryProps) {', """export function SignedInErrorBoundary({ retry, error }: ErrorBoundaryProps) {
  console.log('[lab]', 'SCREEN', String(error), error?.stack?.slice(0, 900) ?? '');
  void fetch(`http://localhost:3611/broke?${encodeURIComponent(String(error) + (error?.stack?.slice(0, 900) ?? ''))}`).catch(() => undefined);""")
