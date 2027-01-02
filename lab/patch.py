"""The preview build only: a verse stands after the #, so the preview's own way in has to look at the path alone."""
from pathlib import Path
p = Path('src/web-demo/demo-native.ts'); s = p.read_text(); a = "go.split('?')[0]"
assert a in s; p.write_text(s.replace(a, 'go.split(/[?#]/)[0]'))
# No live address anywhere in what is built
p = Path('src/constants/config.ts'); s = p.read_text(); a = 'https://muhasabah-api.onrender.com/api/v1'; assert a in s; p.write_text(s.replace(a, 'http://localhost:3611/api/v1'))

# What the hold on a row sees of a finger, and when
p = Path('node_modules/react-native-gesture-handler/apple/Handlers/RNPanHandler.m'); s = p.read_text()
def put(a, b):
    global s
    assert s.count(a) == 1, (s.count(a), a); s = s.replace(a, b)
put("""@implementation RNBetterPanGestureRecognizer {""", """@interface LabBeat : NSObject
@end
@implementation LabBeat
+ (void)load { dispatch_async(dispatch_get_main_queue(), ^{ __block double was = CACurrentMediaTime(); [NSTimer scheduledTimerWithTimeInterval:0.02 repeats:YES block:^(NSTimer *t) { double now = CACurrentMediaTime(); if (now - was > 0.12) NSLog(@"LABPAN stood %.0f ms until %.3f", (now - was) * 1000, now); was = now; }]; }); }
@end

@implementation RNBetterPanGestureRecognizer {
  int _labMoves;""")
put("""  self.state = UIGestureRecognizerStateBegan;
  // Send""", """  CGPoint tr = [self translationInView:self.view.window], at = [self locationInView:self.view.window];
  NSLog(@"LABPAN %p HELD now=%.3f state=%ld moved=%.1f at=%.1f moves=%d", self, CACurrentMediaTime(), (long)self.state, tr.y, at.y, _labMoves);
  self.state = UIGestureRecognizerStateBegan;
  // Send""")
put("""  if (!isnan(_activateAfterLongPress)) {
    [self performSelector""", """  if (!isnan(_activateAfterLongPress)) {
    _labMoves = 0; NSLog(@"LABPAN %p began touch=%.3f now=%.3f at=%.1f", self, event.timestamp, CACurrentMediaTime(), [self locationInView:self.view.window].y);
    [self performSelector""")
put("""  [_gestureHandler.pointerTracker touchesMoved:touches withEvent:event];

  if (self.state""", """  [_gestureHandler.pointerTracker touchesMoved:touches withEvent:event];
  if (!isnan(_activateAfterLongPress) && _labMoves++ < 40) NSLog(@"LABPAN %p move touch=%.3f now=%.3f at=%.1f moved=%.1f state=%ld", self, event.timestamp, CACurrentMediaTime(), [self locationInView:self.view.window].y, [self translationInView:self.view.window].y, (long)self.state);

  if (self.state""")
put("""  [self triggerActionFromReset];
  [_gestureHandler.pointerTracker reset];""", """  if (!isnan(_activateAfterLongPress)) NSLog(@"LABPAN %p reset now=%.3f state=%ld", self, CACurrentMediaTime(), (long)self.state);
  [self triggerActionFromReset];
  [_gestureHandler.pointerTracker reset];""")
p.write_text(s)
