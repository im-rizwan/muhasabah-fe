"""The app as it is, but for the lab's address, plain http to this computer, and lab.ts beside it."""
import shutil; from pathlib import Path
shutil.copy('lab/lab.ts', 'src/lab.ts')
p = Path('index.ts'); s = p.read_text(); a = "    require('expo-router/entry');\n  }\n} else"; assert a in s
p.write_text(s.replace(a, "    require('expo-router/entry');\n    require('@/lab');\n  }\n} else", 1))
Path('.env.production.local').write_text('EXPO_PUBLIC_API_URL=http://localhost:3611/api/v1\n')
# LAB_LATE=1: as iOS starts it for the automation, with nobody there for 15 seconds
p = Path('modules/pause/ios/Shortcut/PausePresence.swift'); s = p.read_text(); a = '    PausePresence.shared.start()\n    return true'; assert s.count(a) == 1
p.write_text(s.replace(a, """    if ProcessInfo.processInfo.environment["LAB_LATE"] == "1" {
      DispatchQueue.main.asyncAfter(deadline: .now() + 15) { PausePresence.shared.start(); NotificationCenter.default.post(name: UIApplication.didBecomeActiveNotification, object: nil) }
    } else { PausePresence.shared.start() }
    return true"""))
# The live server's address isn't in the lab's app at all, not even as what it falls back to
p = Path('src/constants/config.ts'); s = p.read_text(); a = "'https://muhasabah-api.onrender.com/api/v1'"; assert s.count(a) == 1
p.write_text(s.replace(a, "'http://localhost:3611/api/v1'"))
