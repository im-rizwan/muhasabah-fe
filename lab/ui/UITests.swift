import XCTest

/// Starting again, and getting the entries back, on a simulator, pressed as a person would.
final class UITests: XCTestCase {
  let app = XCUIApplication(bundleIdentifier: "com.muhasabah.app")
  let look = ProcessInfo.processInfo.environment["LOOK"] ?? "light"
  static var number = 0
  override func setUp() { continueAfterFailure = true }
  func shot(_ name: String) {
    UITests.number += 1
    try? XCUIScreen.main.screenshot().pngRepresentation.write(to: URL(fileURLWithPath: String(format: "/tmp/lab/shots/%@-%02d-%@.png", look, UITests.number, name)))
  }
  func say(_ line: String) {
    let h = FileHandle(forWritingAtPath: "/tmp/lab/shots/results.txt")!
    h.seekToEndOfFile(); h.write((line + "\n").data(using: .utf8)!); h.closeFile()
  }
  func words() -> String { app.staticTexts.allElementsBoundByIndex.prefix(14).map { $0.label }.joined(separator: " | ") }
  func check(_ what: String, _ ok: Bool) { say((ok ? "PASS " : "FAIL ") + what + (ok ? "" : " (\(words()))")); if !ok { shot("failed") } }
  func any(_ part: String) -> XCUIElement { app.descendants(matching: .any).matching(NSPredicate(format: "label CONTAINS %@", part)).firstMatch }
  func has(_ part: String, _ wait: TimeInterval = 20) -> Bool { any(part).waitForExistence(timeout: wait) }
  /// The last one on the page with these words: "Sign in" is a title, a link and a button
  func press(_ label: String, _ wait: TimeInterval = 1.6) {
    let all = app.descendants(matching: .any).matching(NSPredicate(format: "label == %@", label))
    guard all.firstMatch.waitForExistence(timeout: 6) else { return check("press \(label)", false) }
    let e = all.allElementsBoundByIndex.last { $0.isHittable } ?? all.firstMatch
    e.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.5)).tap(); Thread.sleep(forTimeInterval: wait)
  }
  /// In the middle of what is drawn: some texts have a twin without any size, which can't be tapped
  func seen(_ q: XCUIElementQuery) -> XCUIElement? { q.allElementsBoundByIndex.filter { $0.frame.width > 8 && $0.frame.height > 8 }.min { $0.frame.width * $0.frame.height < $1.frame.width * $1.frame.height } }
  func middle(_ e: XCUIElement) { e.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.5)).tap() }
  func hide() { if app.keyboards.firstMatch.exists { app.swipeDown(velocity: .fast); Thread.sleep(forTimeInterval: 0.8) }; if app.keyboards.firstMatch.exists { if let t = app.staticTexts.allElementsBoundByIndex.first(where: { $0.frame.width > 8 && $0.frame.minY > 50 }) { middle(t) }; Thread.sleep(forTimeInterval: 0.8) } }
  func notNow() { let b = XCUIApplication(bundleIdentifier: "com.apple.springboard").buttons["Not Now"]; if b.waitForExistence(timeout: 1.5) { b.tap() }; let c = app.buttons["Not Now"]; if c.exists { c.tap() } }
  func server(_ what: String) -> String { (try? String(contentsOf: URL(string: "http://localhost:3611/\(what)")!, encoding: .utf8)) ?? "" }
  func waits() -> Bool { !server("about").contains("\"removalDue\":null") }
  /// The app says itself when it's done: how long that takes is the Mac's matter
  func lab(_ what: String, _ wait: TimeInterval) {
    _ = server("did-nothing"); app.open(URL(string: "muhasabah:///?lab=\(what)")!)
    let board = XCUIApplication(bundleIdentifier: "com.apple.springboard"); if board.buttons["Open"].waitForExistence(timeout: 2) { board.buttons["Open"].tap() }
    var did = ""; let end = Date().addingTimeInterval(150)
    while Date() < end { did = server("did"); if did.contains("done-\(what)") || did.contains("failed-\(what)") { break }; Thread.sleep(forTimeInterval: 1) }
    if !did.contains("done-\(what)") { check("lab \(what):\(did)", false) }; Thread.sleep(forTimeInterval: 3)
  }
  func restart() { app.terminate(); app.launch(); _ = app.staticTexts.firstMatch.waitForExistence(timeout: 60); Thread.sleep(forTimeInterval: 5) }
  func start(_ label: String, _ wait: TimeInterval = 2) {
    let q = app.descendants(matching: .any).matching(NSPredicate(format: "label CONTAINS %@", label)); guard q.firstMatch.waitForExistence(timeout: 6) else { return check("press \(label)", false) }
    for _ in 0..<4 { if let e = seen(q), e.isHittable { middle(e); break }; app.swipeUp(velocity: .slow); Thread.sleep(forTimeInterval: 1) }
    Thread.sleep(forTimeInterval: wait)
  }
  func test1() {
    app.launch(); Thread.sleep(forTimeInterval: 6); if look != "light" { lab("out", 6) }; _ = server("reset")
    lab("in", 14); check("Today", has("Fajr")); shot("today")
    _ = server("wait"); restart(); check("the phone with the entries asks", has("Your entries will be erased on")); shot("waits"); press("Erase them"); check("says the day", has("That happens on")); shot("let-go")
    restart(); press("Keep my entries"); check("stopped", !waits()); shot("kept")
    lab("out", 6); lab("login", 8); check("locked", has("Open your entries")); hide(); shot("locked"); press("I don’t have a code", 2); check("the phone first", has("Use my other phone")); shot("without"); press("Erase my earlier entries"); check("asked twice", has("Erase your earlier entries?") && !waits()); shot("sure")
    press("Keep my entries"); check("nothing happened", !waits()); press("I don’t have a code", 2); press("Erase my earlier entries"); start("Erase them on", 5); check("now it waits", waits()); shot("begun")
    lab("onboard", 8); check("Today says the day", has("Your earlier entries are erased on")); shot("today-after"); restart(); check("also after a restart", has("Your earlier entries are erased on"))
    start("Close “Your earlier", 2); check("closes for the day", !has("Your earlier entries are erased on", 2)); shot("closed"); app.open(URL(string: "muhasabah://settings")!); Thread.sleep(forTimeInterval: 4); app.swipeUp(velocity: .slow); Thread.sleep(forTimeInterval: 1); check("Settings says the day", has("Your earlier entries are erased on")); shot("settings"); start("Recovery code", 2); shot("settings-code")
    press("Get them back", 2); check("back to the lock", has("Open your entries")); hide(); shot("back"); press("Use my other phone instead", 4); check("the scan opens there too", has("Nothing to type here")); shot("scan")
    _ = server("stop"); restart(); check("stopped: it is still open", has("Your earlier entries are still there")); shot("stopped"); restart(); check("and at the second start", has("Your earlier entries are still there")); shot("stopped-twice")
  }
}
