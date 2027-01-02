"""The preview build only: a verse stands after the #, so the preview's own way in has to look at the path alone."""
from pathlib import Path
p = Path('src/web-demo/demo-native.ts'); s = p.read_text(); a = "go.split('?')[0]"
assert a in s; p.write_text(s.replace(a, 'go.split(/[?#]/)[0]'))

# What is felt, written down: a simulator has no motor. Whoever asks for it stands beside it: Apple's own bar, or the app.
p = Path('modules/tab-feel/ios/TabFeelModule.swift'); s = p.read_text()
s = s.replace('AsyncFunction("start") { () -> Bool in', 'AsyncFunction("start") { () -> Bool in\n      LabFeel.once', 1) + """
enum LabFeel {
  static func write(_ line: String) {
    guard let h = FileHandle(forWritingAtPath: "/tmp/lab/shots/marks.txt") else { return }
    h.seekToEndOfFile(); h.write((line + "\\n").data(using: .utf8)!); h.closeFile()
  }
  static func who() -> String {
    Thread.callStackSymbols.dropFirst(2).prefix(9).compactMap { l in l.split(separator: " ", omittingEmptySubsequences: true).dropFirst().first.map(String.init) }.reduce(into: [String]()) { if $0.last != $1 { $0.append($1) } }.joined(separator: " < ")
  }
  static let once: Void = {
    for name in ["UIFeedbackGenerator", "UISelectionFeedbackGenerator", "UIImpactFeedbackGenerator", "UINotificationFeedbackGenerator"] {
      guard let c: AnyClass = NSClassFromString(name) else { continue }
      var n: UInt32 = 0
      guard let ms = class_copyMethodList(c, &n) else { continue }
      for i in 0..<Int(n) {
        let m = ms[i], sel = method_getName(m), s = NSStringFromSelector(sel), t = method_getTypeEncoding(m).map { String(cString: $0) } ?? ""
        write("has \\(name) \\(s) \\(t)")
        guard ["selectionChanged", "impactOccurred", "_selectionChanged", "_impactOccurred"].contains(s), t.hasPrefix("v") else {
          if s == "impactOccurredWithIntensity:" {
            typealias F = @convention(c) (AnyObject, Selector, CGFloat) -> Void
            let was = unsafeBitCast(method_getImplementation(m), to: F.self)
            let b: @convention(block) (AnyObject, CGFloat) -> Void = { o, v in write("felt \\(name).\\(s) \\(v) by \\(who())"); was(o, sel, v) }
            method_setImplementation(m, imp_implementationWithBlock(b))
          } else if s.hasSuffix("atLocation:") || s.hasSuffix("AtLocation:"), s.filter({ $0 == ":" }).count == 1 {
            typealias F = @convention(c) (AnyObject, Selector, CGPoint) -> Void
            let was = unsafeBitCast(method_getImplementation(m), to: F.self)
            let b: @convention(block) (AnyObject, CGPoint) -> Void = { o, v in write("felt \\(name).\\(s) by \\(who())"); was(o, sel, v) }
            method_setImplementation(m, imp_implementationWithBlock(b))
          }
          continue
        }
        typealias F = @convention(c) (AnyObject, Selector) -> Void
        let was = unsafeBitCast(method_getImplementation(m), to: F.self)
        let b: @convention(block) (AnyObject) -> Void = { o in write("felt \\(name).\\(s) by \\(who())"); was(o, sel) }
        method_setImplementation(m, imp_implementationWithBlock(b))
      }
      free(ms)
    }
  }()
}
"""
s = s.replace('      return !found.isEmpty', '      LabFeel.write("bars \\(found.count), watched \\(found.filter { ($0.gestureRecognizers ?? []).contains(where: { $0 is TabWatcher }) }.count)")\n      return !found.isEmpty', 1)
s = s.replace('    on = now\n', '    on = now\n    LabFeel.write("passes to \\(now.map(String.init) ?? "off")")\n', 1)
p.write_text(s)

# An iPhone from before the glass, on the same simulator: "look=capsule".
p = Path('src/theme/system-glass.ts'); s = p.read_text(); a = 'export function usesSystemGlass(): boolean {'
assert a in s
s = s.replace(a, a + "\n  if (Platform.OS === 'ios' && String(Settings.get('demo') ?? '').includes('look=capsule')) return false;").replace("import { Platform } from", "import { Platform, Settings } from")
p.write_text(s)
# No live address anywhere in what is built
p = Path('src/constants/config.ts'); s = p.read_text(); a = 'https://muhasabah-api.onrender.com/api/v1'; assert a in s; p.write_text(s.replace(a, 'http://localhost:3611/api/v1'))
