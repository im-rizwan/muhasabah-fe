"""Lets the app say every touch, press, focus and page to the stand-in, to see where a press gets lost."""
from pathlib import Path
Path('src/saw.ts').write_text("export const saw = (what: string) => void fetch(`http://localhost:3611/saw?${encodeURIComponent(what)}`).catch(() => undefined);\n")
def ed(p, *rs):
    s = Path(p).read_text()
    for a, b in rs: assert s.count(a) == 1, (p, a, s.count(a)); s = s.replace(a, b)
    Path(p).write_text("import { saw } from '@/saw';\n" + s)
ed('src/components/layout/BackLink.tsx', ("      onPress={onPress}\n", "      onPressIn={() => saw('  Back: in')}\n      onPressOut={() => saw('  Back: out')}\n      onPress={() => (saw('  Back: pressed'), onPress())}\n"))
ed('src/features/navigation.ts', ("  if (router.canGoBack()) router.back();\n", "  saw(`  goBackOr, can ${router.canGoBack()}`);\n  if (router.canGoBack()) router.back();\n"))
ed('src/components/ui/OTPInput.tsx', ("onPress={() => inputRef.current?.focus()}", "onPressIn={() => saw('  boxes: in')} onPress={() => (saw(`  boxes: pressed, has it ${inputRef.current?.isFocused()}`), inputRef.current?.focus())}"),
   ("onFocus={() => setFocused(true)}", "onFocus={() => (saw('  field: focus'), setFocused(true))}"), ("onBlur={() => setFocused(false)}", "onBlur={() => (saw('  field: blur'), setFocused(false))}"))
ed('src/app/_layout.tsx', ("    <GestureHandlerRootView style={styles.root}>\n", "    <GestureHandlerRootView style={styles.root} onTouchStart={(e) => saw(`  touch ${Math.round(e.nativeEvent.pageX)},${Math.round(e.nativeEvent.pageY)}`)} onTouchCancel={() => saw('  touch cancelled')}>\n"),
   ("  useIconShortcuts();\n", "  useIconShortcuts();\n  const nav = useRootNavigationState() as any;\n  const pages = JSON.stringify((nav?.routes ?? []).map((r: any) => r.name));\n  useEffect(() => saw(`  pages ${pages}`), [pages]);\n  useEffect(() => { const s = (['keyboardWillShow', 'keyboardDidShow', 'keyboardDidHide'] as const).map((k) => Keyboard.addListener(k, () => saw(`  ${k}`))); return () => s.forEach((x) => x.remove()); }, []);\n"))
p = Path('src/app/_layout.tsx'); s = p.read_text()
import re
s = s.replace("import { Stack } from 'expo-router';", "import { Stack, useRootNavigationState } from 'expo-router';\nimport { Keyboard } from 'react-native';") if 'Keyboard' not in s.split("from 'react-native'")[0] else s.replace("import { Stack } from 'expo-router';", "import { Stack, useRootNavigationState } from 'expo-router';")
p.write_text(s)
