"""The preview build only: a verse stands after the #, so the preview's own way in has to look at the path alone."""
from pathlib import Path
p = Path('src/web-demo/demo-native.ts'); s = p.read_text(); a = "go.split('?')[0]"
assert a in s; p.write_text(s.replace(a, 'go.split(/[?#]/)[0]'))
# Ways to keep the page still under a held finger, side by side: &hand=again|lock in the demo's address
p = Path('src/web-demo/demo-native.ts'); s = p.read_text(); a = "  const go = query.go;"; assert a in s
p.write_text(s.replace(a, "  (globalThis as { __hand?: string }).__hand = query.hand ?? '';\n" + a))
p = Path('src/components/ui/DaySlide.tsx'); s = p.read_text()
def put(a, b):
    global s
    assert a in s, a
    s = s.replace(a, b, 1)
put("  const tell = useCallback((words: Heard[]) => hears.current(words), []);", """  const way = useSharedValue((globalThis as { __hand?: string }).__hand ?? '');
  const tell = useCallback((words: Heard[]) => {
    const lab = globalThis as { __hand?: string; __scroll?: { setNativeProps: (p: object) => void } | null };
    if (lab.__hand === 'lock') for (const { word } of words) if (word === 'held' || word === 'rest') lab.__scroll?.setNativeProps({ scrollEnabled: word === 'rest' });
    hears.current(words);
  }, []);""")
put("    const move = (e: GestureTouchEvent) => {\n      'worklet';\n      for (const t of e.changedTouches) moved(t);", "    const move = (e: GestureTouchEvent, manager: GestureStateManager) => {\n      'worklet';\n      const { mode } = sim.value.hand;\n      if (way.value === 'again' && mode !== 'none' && mode !== 'wait' && mode !== 'page' && mode !== 'over') manager.activate();\n      for (const t of e.changedTouches) moved(t);")
put("[plan.whole, plan.days, before, after, sim, planV, handV, run, listen, grid, tall]", "[plan.whole, plan.days, before, after, sim, planV, handV, run, listen, grid, tall, way]")
p.write_text(s)
p = Path('src/components/layout/TabScreen.tsx'); s = p.read_text()
put("    <ScrollView\n      style={styles.scroll}", "    <ScrollView\n      ref={(v) => { (globalThis as { __scroll?: unknown }).__scroll = v; }}\n      style={styles.scroll}")
p.write_text(s)
