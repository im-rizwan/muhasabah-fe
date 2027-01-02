import XCTest

/// Slide on a simulator, pressed as a person would.
final class UITests: XCTestCase {
  let app = XCUIApplication(bundleIdentifier: "com.muhasabah.app")
  var number = 0
  override func setUp() { continueAfterFailure = true }
  func shot(_ name: String) {
    number += 1
    try? XCUIScreen.main.screenshot().pngRepresentation.write(to: URL(fileURLWithPath: String(format: "/tmp/lab/shots/light-%02d-%@.png", number, name)))
  }
  func say(_ line: String) {
    let h = FileHandle(forWritingAtPath: "/tmp/lab/shots/results.txt")!
    h.seekToEndOfFile(); h.write((line + "\n").data(using: .utf8)!); h.closeFile()
  }
  func check(_ what: String, _ ok: Bool, _ extra: String = "") { say((ok ? "PASS " : "FAIL ") + what + (extra.isEmpty ? "" : " (\(extra))")) }
  func open(_ go: String, _ wait: TimeInterval = 9) {
    app.terminate(); app.launchArguments = ["-demo", "muhasabah://demo?\(go.hasPrefix("?") ? String(go.dropFirst()) : "data=rich&go=" + go)"]; app.launch(); Thread.sleep(forTimeInterval: wait)
  }
  func any(_ start: String) -> XCUIElement { app.descendants(matching: .any).matching(NSPredicate(format: "label BEGINSWITH[c] %@", start)).firstMatch }
  @discardableResult func press(_ label: String, _ wait: TimeInterval = 1.3) -> Bool {
    let exact = app.descendants(matching: .any).matching(NSPredicate(format: "label ==[c] %@", label)).firstMatch
    let e = exact.waitForExistence(timeout: 4) ? exact : any(label)
    guard e.waitForExistence(timeout: 3) else { check("press \"\(label)\"", false); return false }
    e.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.5)).tap(); Thread.sleep(forTimeInterval: wait); return true
  }
  func drag(_ from: CGFloat, _ to: CGFloat, slow: Bool = false) {
    let a = app.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: from)), b = app.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: to))
    a.press(forDuration: 0.05, thenDragTo: b, withVelocity: slow ? .slow : .fast, thenHoldForDuration: slow ? 0.3 : 0); Thread.sleep(forTimeInterval: 0.6)
  }
  /// The verses in sight, from the top: "Al-Mulk, verse 13@210"
  func refs() -> [String] {
    app.staticTexts.matching(NSPredicate(format: "label MATCHES %@", ".+, verse [0-9]+(, bookmarked)?")).allElementsBoundByIndex.filter { $0.frame.minY > 40 && $0.frame.maxY < 860 }.sorted { $0.frame.minY < $1.frame.minY }.map { "\($0.label)@\(Int($0.frame.minY))" }
  }

  func words() -> String { app.staticTexts.allElementsBoundByIndex.prefix(12).map { $0.label }.joined(separator: " | ") }
  func has(_ start: String, _ wait: TimeInterval = 6) -> Bool { any(start).waitForExistence(timeout: wait) }
  var bar: XCUIElement { app.descendants(matching: .any).matching(NSPredicate(format: "label == %@", "Your day")).firstMatch }
  func said() -> String { (bar.value as? String) ?? "" }
  func at(_ x: CGFloat, _ y: CGFloat = 54) -> XCUICoordinate { bar.coordinate(withNormalizedOffset: .zero).withOffset(CGVector(dx: x, dy: y)) }
  var close: XCUIElement { app.buttons["Close"].firstMatch }
  func shut() { if close.exists { close.tap(); Thread.sleep(forTimeInterval: 0.8) } }
  var any_: XCUIElement { app.descendants(matching: .any).matching(NSPredicate(format: "label IN %@", ["Your day", "Seven days", "The last five weeks"])).allElementsBoundByIndex.max { $0.frame.height < $1.frame.height } ?? bar }
  let names = ["Morning adhkar", "Quran", "Istighfar", "Learn", "Everything I say", "Before I sleep", "Fast", "No phone before Fajr", "Gym", "Drink water", "Call one relative", "Two pages", "Put something", "Tidy"]
  func plan(_ data: String = "long") -> Bool {
    open("?data=\(data)&at=15:50&go=%2Fplan%3Fsection%3Droutine", 13); if !has("Add to your routine", 40) { check("the routine is there", false, words()); return false }
    drag(0.7, 0.45, slow: true); Thread.sleep(forTimeInterval: 0.6); return true
  }
  /// The habits in sight, from the top, with their rows' boxes.
  func rows() -> [(String, CGRect)] {
    app.buttons.matching(NSPredicate(format: "label CONTAINS ', '")).allElementsBoundByIndex.compactMap { e in let l = e.label; guard let n = names.first(where: { l.hasPrefix($0) }) else { return nil }; let f = e.frame; return f.width > 200 && f.minX < 60 && f.midY > 150 && f.midY < 700 ? (n, f) : nil }.sorted { $0.1.midY < $1.1.midY }
  }
  func order() -> [String] { rows().map { $0.0 } }
  func point(_ x: CGFloat, _ y: CGFloat) -> XCUICoordinate { app.coordinate(withNormalizedOffset: .zero).withOffset(CGVector(dx: x, dy: y)) }
  func pull(_ r: CGRect, dx: CGFloat = 0, to y: CGFloat, _ v: CGFloat, press: TimeInterval = 0.02, hold: TimeInterval = 0.15, at o: CGVector = .zero) {
    point(r.maxX + 24 + o.dx, r.midY + o.dy).press(forDuration: press, thenDragTo: point(r.maxX + 24 + dx + o.dx, y + o.dy), withVelocity: XCUIGestureVelocity(rawValue: v), thenHoldForDuration: hold); Thread.sleep(forTimeInterval: 0.6)
  }
  func stands(_ n: String) -> CGFloat? { rows().first { $0.0 == n }?.1.midY }
  func scrolls(_ name: String) {
    guard plan() else { return }; var wrong: [String] = []
    for i in 0..<24 { let before = order(); let up = i % 2 == 0, x = CGFloat(60 + (i * 37) % 220); note("\(name) \(i) \(i % 4 < 2 ? "ordinary" : "slow") begins"); point(x, up ? 560 : 330).press(forDuration: 0.02, thenDragTo: point(x + CGFloat(i), up ? 380 : 510), withVelocity: i % 4 < 2 ? .default : .slow, thenHoldForDuration: 0); Thread.sleep(forTimeInterval: 0.9); if close.exists { wrong.append("\(i) opened"); shut() }; let after = order(); let b = before.filter { after.contains($0) }, a = after.filter { before.contains($0) }; if a != b { wrong.append("\(i) \(up ? "up" : "down") \(i % 4 < 2 ? "ordinary" : "slow"): \(b) then \(a)"); note("\(name) \(i) MOVED A ROW"); shot("moved-\(name)-\(i)") }; if up == false && i % 6 == 5 { guard plan() else { return } } }
    check("\(name): 24 scrolls that begin on a row move no row and open nothing", wrong.isEmpty, wrong.joined(separator: "; "))
  }
  func note(_ s: String) { say("AT \(String(format: "%.3f", CACurrentMediaTime())) \(s)") }
  func test1First() { say("slow \(XCUIGestureVelocity.slow.rawValue) default \(XCUIGestureVelocity.default.rawValue) fast \(XCUIGestureVelocity.fast.rawValue)"); scrolls("first") }
  func test2Again() { scrolls("again") }
  func test3Third() { scrolls("third") }
  func type(_ name: String, _ rest: TimeInterval, _ write: (XCUIElement) -> Void) {
    var got: [String] = []
    for _ in 0..<5 {
      open("?data=rich&at=15:50&go=%2Ftoday", 9); press("Task, add one", 2)
      let f = app.textFields.firstMatch.exists ? app.textFields.firstMatch : app.textViews.firstMatch
      guard f.exists else { got.append("no field"); continue }
      f.tap(); Thread.sleep(forTimeInterval: rest); write(f); Thread.sleep(forTimeInterval: 0.8); got.append((f.value as? String) ?? "-")
    }
    check("typed \(name)", got.allSatisfy { $0 == "Buy dates" }, got.joined(separator: " | ")); shot("typed")
  }
  func test4Typing() {
    type("at the machine's speed, at once", 0.8) { $0.typeText("Buy dates") }
    type("at the machine's speed, keyboard at rest", 3) { $0.typeText("Buy dates") }
    type("letter by letter", 0.8) { f in for c in "Buy dates" { let b = CACurrentMediaTime(); f.typeText(String(c)); let d = CACurrentMediaTime() - b; if d < 0.09 { Thread.sleep(forTimeInterval: 0.09 - d) } } }
  }
  func test5Dark() {
    XCUIDevice.shared.appearance = .dark
    open("?data=rich&at=15:50&go=%2Ftoday", 12); drag(0.8, 0.25, slow: true); drag(0.8, 0.25, slow: true); drag(0.8, 0.25, slow: true); shot("dark-down")
    for _ in 0..<5 { drag(0.35, 0.9) }; press("More ways to use the bar", 2.5); shot("dark-ways"); press("Yesterday", 2); shot("dark-yesterday")
    check("dark: the page is yesterday's", app.descendants(matching: .any).matching(NSPredicate(format: "label CONTAINS[c] %@", "Ibadah yesterday")).firstMatch.exists)
    XCUIDevice.shared.appearance = .light
  }
}
