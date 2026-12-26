import XCTest

/// Quick, Find and the shortcuts on a simulator, pressed as a person would.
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
  func test1Quick() {
    open("%2Ftoday", 14); shot("today"); check("five things in Apple's bar", ["Today", "Plan", "Worship", "Rhythm", "Quick"].allSatisfy { app.tabBars.buttons[$0].exists }, app.tabBars.buttons.allElementsBoundByIndex.map { $0.label }.joined(separator: ", "))
    app.tabBars.buttons["Quick"].tap(); Thread.sleep(forTimeInterval: 1.5); shot("quick"); check("Quick opens its sheet", has("Find anything"), words())
    press("Qibla", 2.5); shot("qibla"); check("two presses to the Qibla", has("281"), words()); press("Close", 1.5); shot("back-on-today"); check("Today is still the tab", app.tabBars.buttons["Today"].isSelected)
    for tab in ["Plan", "Worship", "Rhythm"] { app.tabBars.buttons[tab].tap(); Thread.sleep(forTimeInterval: 1.5); shot(tab.lowercased()); app.tabBars.buttons["Quick"].tap(); check("Quick opens from \(tab)", has("Find anything")); press("Close", 1); check("and stays on \(tab)", app.tabBars.buttons[tab].isSelected) }
    app.tabBars.buttons["Quick"].tap(); press("Growth", 2.5); shot("growth"); check("Growth opens", has("Back"), words()); press("Back", 1.5)
    app.tabBars.buttons["Quick"].tap(); press("Find anything", 2); shot("find"); app.typeText("kaaba"); Thread.sleep(forTimeInterval: 1); shot("find-kaaba"); check("kaaba finds the Qibla", has("Qibla"), words()); press("Qibla", 2.5); check("and opens it", has("281"), words())
  }
  func test2WithoutAccount() {
    open("?account=signedOut", 11); shot("sign-in"); press("Qibla", 2.5); shot("open-qibla"); check("the Qibla opens", has("Use my location"), words()); press("Close", 1.5); check("Close is Sign in again", has("Password"))
    press("Quran", 2.5); shot("open-quran"); press("1, Al-Fatihah", 3); shot("open-reader"); check("it reads", !refs().isEmpty, words()); press("More for verse 1"); shot("open-verse"); check("no bookmark", has("Copy") && !any("Bookmark").exists, words())
  }
  func test3Icon() {
    let phone = XCUIApplication(bundleIdentifier: "com.apple.springboard")
    for (label, sign) in [("Qibla", "281"), ("Carry on reading", "Al-"), ("Count dhikr", "Dhikr"), ("Log a prayer", "Salah today")] {
      for start in ["closed", "open"] {
        if start == "closed" { app.terminate() } else { open("%2Frhythm", 10) }
        XCUIDevice.shared.press(.home); Thread.sleep(forTimeInterval: 2)
        var icon = phone.icons["Muhasabah"].firstMatch
        for _ in 0..<4 where !(icon.exists && icon.isHittable) { phone.swipeLeft(); Thread.sleep(forTimeInterval: 1); icon = phone.icons["Muhasabah"].firstMatch }
        icon.press(forDuration: 1.4); Thread.sleep(forTimeInterval: 1); if label == "Qibla" { shot("long-press-\(start)") }
        let item = phone.buttons.matching(NSPredicate(format: "label BEGINSWITH %@", label)).firstMatch
        guard item.waitForExistence(timeout: 4) else { check("\(label) is in the menu", false, phone.buttons.allElementsBoundByIndex.prefix(12).map { $0.label }.joined(separator: ", ")); shot("no-menu"); continue }
        item.tap(); Thread.sleep(forTimeInterval: start == "closed" ? 9 : 4); shot("\(start)-\(label.lowercased().replacingOccurrences(of: " ", with: "-"))"); check("\(label), from \(start)", has(sign), words())
      }
    }
  }
}
