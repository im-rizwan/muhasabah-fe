import XCTest

/// Water that is nudged for, answered with the app closed, and all of it on a second phone. On a simulator, pressed as a person would.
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
    var again = Date().addingTimeInterval(40)
    while Date() < end {
      did = server("did"); if did.contains("done-\(what)") || did.contains("failed-\(what)") { break }
      if !did.contains("began-\(what)"), Date() > again { again = Date().addingTimeInterval(40); app.open(URL(string: "muhasabah:///?lab=\(what)")!); if board.buttons["Open"].waitForExistence(timeout: 2) { board.buttons["Open"].tap() } }
      Thread.sleep(forTimeInterval: 1)
    }
    if !did.contains("done-\(what)") { check("lab \(what):\(did)", false) }; Thread.sleep(forTimeInterval: 3)
  }
  func restart() { app.terminate(); app.launch(); _ = app.staticTexts.firstMatch.waitForExistence(timeout: 60); Thread.sleep(forTimeInterval: 5) }
  func start(_ label: String, _ wait: TimeInterval = 2) {
    let q = app.descendants(matching: .any).matching(NSPredicate(format: "label CONTAINS %@", label)); guard q.firstMatch.waitForExistence(timeout: 6) else { return check("press \(label)", false) }
    for _ in 0..<4 { if let e = seen(q), e.isHittable { middle(e); break }; app.swipeUp(velocity: .slow); Thread.sleep(forTimeInterval: 1) }
    Thread.sleep(forTimeInterval: wait)
  }
  let phone = XCUIApplication(bundleIdentifier: "com.apple.springboard")
  struct Item { let at: String, title: String, body: String, adds: Bool, first: Bool }
  /// What the app planned and handed to iOS, by the copy the lab keeps
  func nudges(_ day: String) -> [Item] {
    for _ in 0..<20 {
      if let d = server("plan").data(using: .utf8), let o = try? JSONSerialization.jsonObject(with: d) as? [String: Any], let all = o["items"] as? [[String: Any]] {
        let r = all.map { i in Item(at: i["at"] as? String ?? "", title: i["title"] as? String ?? "", body: i["body"] as? String ?? "", adds: (i["actions"] as? [[String: Any]] ?? []).contains { ($0["id"] as? String ?? "").hasPrefix("add:") }, first: (i["away"] as? [Int])?.first == 0) }.filter { $0.adds && $0.first && $0.at.hasPrefix(day) }
        if !r.isEmpty { return r }
      }
      Thread.sleep(forTimeInterval: 1)
    }
    return []
  }
  func date(_ add: Int) -> String { let f = DateFormatter(); f.dateFormat = "yyyy-MM-dd"; f.locale = Locale(identifier: "en_US_POSIX"); f.timeZone = TimeZone(identifier: "Asia/Kolkata"); return f.string(from: Date().addingTimeInterval(Double(add) * 86400)) }
  func allow() { let b = phone.buttons["Allow"]; check("iPhone asks its own question once", b.waitForExistence(timeout: 8)); shot("asks"); if b.exists { b.tap() }; Thread.sleep(forTimeInterval: 4) }
  func down(_ words: String) { for _ in 0..<8 { if let e = seen(app.descendants(matching: .any).matching(NSPredicate(format: "label BEGINSWITH %@", words))), e.frame.maxY < 760, e.frame.minY > 60 { return }; app.swipeUp(velocity: .slow); Thread.sleep(forTimeInterval: 0.8) }; check("find \(words)", false) }
  func tell(_ all: [Item]) { say("    " + all.map { "\($0.at.suffix(5)) \($0.title): \($0.body)" }.joined(separator: "; ")) }
  func test1() {
    _ = server("reset"); app.launch(); Thread.sleep(forTimeInterval: 6); lab("in", 14); check("Today", has("Fajr")); shot("today")
    lab("add", 4); start("Add something else"); start("Drink water"); shot("water")
    for _ in 0..<4 { press("A count, one glass fewer", 0.6) }
    let word = app.textFields["What you count"]; check("the word can be changed", word.waitForExistence(timeout: 5)); word.tap(); word.typeText(String(repeating: XCUIKeyboardKey.delete.rawValue, count: 9) + "liters"); shot("liters")
    check("4 liters can be counted in glasses", has("Count it as 16 glasses", 4)); start("Count it as 16 glasses"); if app.keyboards.firstMatch.exists { word.typeText("\n"); Thread.sleep(forTimeInterval: 1) }; shot("glasses")
    down("Turn them on"); shot("reminder"); check("through the day is suggested", has("Through the day", 2) && has("Times a day", 2))
    press("Turn them on"); allow(); shot("reminder-on"); press("Done", 2); shot("start"); start("Start with this", 5); lab("today", 3); shot("today-water")
    let day = date(0), next = date(1); let first = nudges(day), full = nudges(next); tell(first); tell(full); check("nudges for the rest of today", (2...4).contains(first.count)); check("and four for tomorrow", full.count == 4)
    lab("reminders", 3); shot("settings"); down("Drink water"); shot("settings-habits"); check("Settings says how", has("Through the day, 4 times", 3)); lab("send", 3)
    guard let it = first.first(where: { $0.at > day + "T" + clock(6) }) else { return check("a nudge is still ahead", false) }
    say("    clock: " + server("before?\(it.at)")); restart(); Thread.sleep(forTimeInterval: 6); XCUIDevice.shared.press(.home); Thread.sleep(forTimeInterval: 1); app.terminate(); check("the app is closed", app.state == .notRunning)
    let banner = phone.descendants(matching: .any).matching(NSPredicate(format: "label CONTAINS %@", "Drink water")).firstMatch
    check("the nudge came by itself", banner.waitForExistence(timeout: 260)); shot("nudge"); banner.press(forDuration: 1.3); Thread.sleep(forTimeInterval: 1); shot("nudge-open")
    let one = phone.buttons["+1 glass"].firstMatch; check("one glass can be added there", one.waitForExistence(timeout: 6)); if one.exists { one.tap() }; Thread.sleep(forTimeInterval: 10); check("no screen of the app opened", app.state != .runningForeground)
    app.launch(); Thread.sleep(forTimeInterval: 8); check("one glass of sixteen is there", has("1 of 16")); shot("today-one"); lab("send", 3); let left = nudges(next)
    app.terminate(); say("    new phone: " + server("new-phone")); Thread.sleep(forTimeInterval: 15); app.launch(); Thread.sleep(forTimeInterval: 8); lab("join", 10)
    check("the glass is on the second phone", has("1 of 16")); shot("second"); check("says they came along", has("Your reminders came along")); start("Everything you set on"); allow(); shot("second-on")
    let again = nudges(next); tell(again); check("the same nudges as on the first", again.map { $0.at + $0.title } == left.map { $0.at + $0.title }, "")
    lab("reminders", 4); shot("second-settings"); down("The same on all my phones"); shot("second-phones"); check("says which other phone reminds", has("Reminders on this phone", 3))
  }
  func check(_ what: String, _ ok: Bool, _ extra: String) { check(what, ok) }
  func clock(_ minutes: Int) -> String { let f = DateFormatter(); f.dateFormat = "HH:mm"; f.locale = Locale(identifier: "en_US_POSIX"); f.timeZone = TimeZone(identifier: "Asia/Kolkata"); return f.string(from: Date().addingTimeInterval(Double(minutes) * 60)) }
}
