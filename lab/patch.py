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
# What the phone's own recognizers do meanwhile, line by line, in /tmp/lab/shots/native.txt
p = Path('node_modules/react-native-gesture-handler/apple/Handlers/RNManualHandler.m'); s = p.read_text()
put('#import "RNManualHandler.h"\n', '''#import "RNManualHandler.h"
#import <QuartzCore/QuartzCore.h>
#import <UIKit/UIGestureRecognizerSubclass.h>
void labSay(NSString *line) {
  FILE *f = fopen("/tmp/lab/shots/native.txt", "a"); if (f) { fprintf(f, "%.0f %s\\n", fmod(CACurrentMediaTime(), 10000) * 1000, line.UTF8String); fclose(f); }
}
NSString *labPans(UIView *v) {
  NSMutableString *s = [NSMutableString new];
  for (UIView *u = v; u; u = u.superview) for (UIGestureRecognizer *g in u.gestureRecognizers) if (g.state != UIGestureRecognizerStatePossible || [u isKindOfClass:UIScrollView.class]) [s appendFormat:@" %@:%ld%@", NSStringFromClass(g.class), (long)g.state, [u isKindOfClass:UIScrollView.class] && !((UIScrollView *)u).scrollEnabled ? @"(off)" : @""];
  return s;
}
''')
put("  BOOL _shouldSendBeginEvent;\n}", '''  BOOL _shouldSendBeginEvent;
}

- (void)setState:(UIGestureRecognizerState)state
{
  labSay([NSString stringWithFormat:@"set %ld, was %ld", (long)state, (long)self.state]);
  [super setState:state];
  labSay([NSString stringWithFormat:@"now %ld", (long)self.state]);
}
- (BOOL)canPreventGestureRecognizer:(UIGestureRecognizer *)other
{
  BOOL yes = [super canPreventGestureRecognizer:other];
  labSay([NSString stringWithFormat:@"can prevent %@ (%ld): %d", NSStringFromClass(other.class), (long)other.state, yes]);
  return yes;
}
- (BOOL)canBePreventedByGestureRecognizer:(UIGestureRecognizer *)other
{
  BOOL yes = [super canBePreventedByGestureRecognizer:other];
  labSay([NSString stringWithFormat:@"prevented by %@ (%ld): %d", NSStringFromClass(other.class), (long)other.state, yes]);
  return yes;
}''')
put("  [super touchesMoved:touches withEvent:event];", '''  CGPoint at = [touches.anyObject locationInView:nil];
  labSay([NSString stringWithFormat:@"move %.1f %.1f own %ld%@", at.x, at.y, (long)self.state, labPans(self.view)]);
  [super touchesMoved:touches withEvent:event];''')
put("  [super touchesBegan:touches withEvent:event];", '  labSay([NSString stringWithFormat:@"DOWN%@", labPans(self.view)]);\n  [super touchesBegan:touches withEvent:event];')
put("  [super touchesEnded:touches withEvent:event];", '  labSay([NSString stringWithFormat:@"UP own %ld%@", (long)self.state, labPans(self.view)]);\n  [super touchesEnded:touches withEvent:event];')
put("  [super touchesCancelled:touches withEvent:event];", '  labSay(@"CANCELLED");\n  [super touchesCancelled:touches withEvent:event];')
p.write_text(s)
