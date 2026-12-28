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
  func test1Tap() {
    open("?data=rich&at=15:50&go=%2Ftoday", 14); shot("today"); guard bar.waitForExistence(timeout: 10) else { check("the bar is there", false, words()); return }
    let w = bar.frame.width; say("bar \(bar.frame) \(said())")
    at(10).tap(); Thread.sleep(forTimeInterval: 1.2); shot("fajr"); check("a tap on Fajr opens its choices", close.exists && has("Prayed later", 1), words())
    press("Prayed later", 0.5); press("Done", 1.8); shot("fajr-later"); check("and the choice is on the page", any("Fajr: Prayed later").exists, said())
    open("?data=rich&at=15:50&go=%2Ftoday", 12); var opened = 0, none = 0; var wrong: [String] = []
    for i in 0..<24 {
      at(w * (CGFloat(i) + 0.5) / 24).tap(); Thread.sleep(forTimeInterval: 0.9)
      if close.exists { let heads = app.staticTexts.allElementsBoundByIndex.prefix(80).map { $0.label }; opened += 1; shut(); let name = said().components(separatedBy: ", ")[0]; if !heads.contains(name) { wrong.append("\(i): \(name)") } } else { none += 1; if !said().contains("Begins at") { wrong.append("\(i): nothing for \(said())") } }
    }
    check("24 taps along the bar each open what they are on, and one to come opens none", wrong.isEmpty && opened > 15, "\(opened) opened, \(none) to come. " + wrong.joined(separator: "; "))
  }
  func test2Slides() {
    open("?data=rich&at=15:50&go=%2Ftoday", 14); guard bar.waitForExistence(timeout: 10) else { check("the bar is there", false, words()); return }
    let w = bar.frame.width; var slid = 0, scrolled = 0, moved = 0
    for i in 0..<20 {
      let x = 15 + CGFloat((i * 47) % Int(w - 30)), far = 12 + CGFloat((i * 31) % 150), was = said()
      at(x).press(forDuration: 0.02, thenDragTo: at(x + far < w - 5 ? x + far : x - far, 54 + CGFloat(i % 4)), withVelocity: i % 2 == 0 ? .fast : .default, thenHoldForDuration: 0); Thread.sleep(forTimeInterval: 0.5)
      if close.exists { slid += 1; shut() }; if said() != was { moved += 1 }
    }
    for i in 0..<20 {
      let x = 15 + CGFloat((i * 47) % Int(w - 30)); at(x).press(forDuration: 0.02, thenDragTo: at(x + CGFloat(i % 5), 54 - 20 - CGFloat((i * 29) % 200)), withVelocity: i % 2 == 0 ? .fast : .default, thenHoldForDuration: 0); Thread.sleep(forTimeInterval: 0.6)
      if close.exists { scrolled += 1; shut() }
      drag(0.4, 0.9)
    }
    check("20 slides open nothing", slid == 0, "\(slid) did, \(moved) moved the bar"); check("20 scrolls from the bar open nothing", scrolled == 0, "\(scrolled) did"); shot("after")
  }
  func test3Notes() {
    for (name, q) in [("welcome", "data=returning&at=15:50"), ("friday", "data=rich&at=11:00&day=2027-01-01"), ("offer", "data=rich&at=15:50&day=2027-01-05")] {
      open("?\(q)&go=%2Ftoday", 14); let c = app.descendants(matching: .any).matching(NSPredicate(format: "label BEGINSWITH %@", "Close “")).firstMatch
      guard c.waitForExistence(timeout: 6), bar.exists else { check("\(name): a note is there", false, words()); continue }
      shot(name); let y = bar.frame.minY; check("\(name): its cross is 44 or more to touch", c.frame.width >= 44 && c.frame.height >= 44, "\(c.frame)"); c.tap(); Thread.sleep(forTimeInterval: 1.0); shot(name + "-closed")
      check("\(name): one press closes it, and the day comes up", !c.exists && bar.frame.minY < y - 40, "\(y) to \(bar.frame.minY)")
    }
  }
}
