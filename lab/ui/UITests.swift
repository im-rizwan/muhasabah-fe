import XCTest

/// The time ahead on a simulator, pressed as a person would.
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
  func open(_ go: String, born: String = "1996-03-14", _ wait: TimeInterval = 9) {
    app.terminate(); app.launchArguments = ["-demo", "muhasabah://demo?data=rich&born=\(born)&go=\(go)"]; app.launch(); Thread.sleep(forTimeInterval: wait)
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
  func life() -> String { app.descendants(matching: .any).matching(NSPredicate(format: "label CONTAINS 'Each box is one' AND label CONTAINS 'days lived'")).firstMatch.label }
  func test1Sizes() {
    open("%2Frhythm%2Fahead", 14); shot("opens"); check("opens on months", life().contains("one month"), life())
    for (z, b) in [("Years", "year"), ("Weeks", "week")] { press(z); shot(z.lowercased()); check(z + " is said", life().hasSuffix("Each box is one \(b)."), life()) }
    press("Days", 1.8); shot("days"); let now = app.descendants(matching: .any).matching(NSPredicate(format: "label BEGINSWITH 'Lunar year' AND label CONTAINS 'today, and'")).firstMatch
    check("days opens at today", now.exists && now.isHittable)
    let w = app.descendants(matching: .any).matching(identifier: "life-days").firstMatch; check("the window of days", w.exists)
    if w.exists { let a = w.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.2)), b = w.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.9)); a.press(forDuration: 0.05, thenDragTo: b); Thread.sleep(forTimeInterval: 1.5); shot("days-up"); a.press(forDuration: 0.05, thenDragTo: b); Thread.sleep(forTimeInterval: 1.5); shot("days-further-up"); check("the page itself stayed", any("If you lived 63 years").isHittable) }
    press("Go to today", 1.8); shot("back-to-today"); check("Go to today comes back", now.exists && now.isHittable)
  }
  func test2Ages() {
    for (n, b) in [("near", "1966-03-14"), ("past", "1956-03-14")] { open("%2Frhythm%2Fahead", born: b); shot(n); press("Days", 1.8); shot(n + "-days") }
    open("%2Frhythm"); shot("rhythm"); open("%2Frhythm%2Fahead"); drag(0.85, 0.2); shot("below"); drag(0.85, 0.2); shot("below-2")
  }
}
