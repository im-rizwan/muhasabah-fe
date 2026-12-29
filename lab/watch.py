"""Code fields side by side over the first page, each with something else about it, to see which of them iOS finds."""
from pathlib import Path
p = Path('src/components/ui/OTPInput.tsx'); s = p.read_text()
def r(a, b):
    global s; assert s.count(a) == 1, (a, s.count(a)); s = s.replace(a, b)
r("  autoFocus?: boolean;\n}", "  autoFocus?: boolean;\n  probe?: { opacity?: number; view?: boolean; noValue?: boolean; noState?: boolean; colour?: boolean; noHint?: boolean };\n}")
r("showFocus, autoFocus },", "showFocus, autoFocus, probe },")
r("          style={styles.hiddenInput}\n", "          {...(probe?.noValue ? { accessibilityValue: undefined } : null)}\n          {...(probe?.noState ? { accessibilityState: undefined } : null)}\n          style={[styles.hiddenInput, probe?.opacity !== undefined && { opacity: probe.opacity }, probe?.colour && { color: 'black' }]}\n")
r("      <Pressable\n        onPress={() => inputRef.current?.focus()}\n        disabled={disabled}\n        accessible={false}\n        style={styles.boxes}\n      >", "      <Box\n        onPress={() => inputRef.current?.focus()}\n        disabled={disabled}\n        {...(probe?.view ? null : { accessible: false })}\n        style={styles.boxes}\n      >")
r("      </Pressable>\n", "      </Box>\n")
r("  const theme = useTheme();\n  const styles = useStyles();\n  const inputRef", "  const Box = (probe?.view ? View : Pressable) as typeof Pressable;\n  const theme = useTheme();\n  const styles = useStyles();\n  const inputRef")
p.write_text(s)
p = Path('src/app/_layout.tsx'); s = p.read_text()
r("      <StatusBarScrim />\n", """      <StatusBarScrim />
      <View style={{ position: 'absolute', top: 60, left: 20, right: 20, bottom: 0, backgroundColor: 'white', zIndex: 9 }}>
        {(Object.entries({ o0: { opacity: 0 }, o002: { opacity: 0.02 }, o005: { opacity: 0.05 }, o01: { opacity: 0.1 }, o05: { opacity: 0.5 }, o1: { opacity: 1 }, o1view: { opacity: 1, view: true }, o1novalue: { opacity: 1, noValue: true }, o1nostate: { opacity: 1, noState: true }, o1colour: { opacity: 1, colour: true }, o002view: { opacity: 0.02, view: true }, o002novalue: { opacity: 0.02, noValue: true } }) as [string, object][]).map(([k, probe]) => (
          <OTPInput key={k} value="" onChange={() => undefined} label={`probe ${k}.`} probe={probe} />
        ))}
      </View>
""")
s = "import { View } from 'react-native';\nimport { OTPInput } from '@/components/ui/OTPInput';\n" + s
p.write_text(s)
