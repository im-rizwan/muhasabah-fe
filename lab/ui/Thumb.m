#import "Thumb.h"
@interface NSObject (Thumb)
- (id)initForTouchAtPoint:(CGPoint)point offset:(double)offset;
- (void)moveToPoint:(CGPoint)point atOffset:(double)offset;
- (void)liftUpAtOffset:(double)offset;
- (id)initWithName:(NSString *)name interfaceOrientation:(long long)orientation;
- (id)initWithName:(NSString *)name;
- (void)addPointerEventPath:(id)path;
- (BOOL)synthesizeWithError:(NSError **)error;
- (id)eventSynthesizer;
- (void)synthesizeEvent:(id)event completion:(void (^)(BOOL, NSError *))done;
@end
NSString *playThumb(NSArray<NSArray<NSNumber *> *> *p) {
  Class P = NSClassFromString(@"XCPointerEventPath"), R = NSClassFromString(@"XCSynthesizedEventRecord");
  if (!P || !R) return @"no classes";
  CGPoint (^at)(NSArray<NSNumber *> *) = ^(NSArray<NSNumber *> *q) { return CGPointMake(q[0].doubleValue, q[1].doubleValue); };
  id path = [[P alloc] initForTouchAtPoint:at(p[0]) offset:0];
  for (NSUInteger i = 1; i < p.count; i++) [path moveToPoint:at(p[i]) atOffset:p[i][2].doubleValue / 1000];
  [path liftUpAtOffset:p.lastObject[2].doubleValue / 1000 + 0.004];
  id record = [R instancesRespondToSelector:@selector(initWithName:interfaceOrientation:)] ? [[R alloc] initWithName:@"thumb" interfaceOrientation:1] : [(NSObject *)[R alloc] initWithName:@"thumb"];
  [record addPointerEventPath:path];
  __block NSString *said = @"";
  id device = XCUIDevice.sharedDevice;
  if ([device respondsToSelector:@selector(eventSynthesizer)]) {
    dispatch_semaphore_t end = dispatch_semaphore_create(0);
    [[device eventSynthesizer] synthesizeEvent:record completion:^(BOOL ok, NSError *e) { if (!ok) said = e.description ?: @"refused"; dispatch_semaphore_signal(end); }];
    if (dispatch_semaphore_wait(end, dispatch_time(DISPATCH_TIME_NOW, 20 * NSEC_PER_SEC))) return @"no answer";
    return said;
  }
  NSError *e = nil;
  if ([record respondsToSelector:@selector(synthesizeWithError:)]) return [record synthesizeWithError:&e] ? @"" : (e.description ?: @"refused");
  return @"no way to play it";
}
