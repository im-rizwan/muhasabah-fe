import XCTest

/// Today below the bar on a simulator, pressed as a person would.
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
  func start(_ go: String = "?data=rich&at=15:50&go=%2Ftoday") -> Bool { open(go, 12); if bar.waitForExistence(timeout: 45) { return true }; check("the bar is there", false, words()); return false }
  func labelled(_ part: String) -> XCUIElement { app.descendants(matching: .any).matching(NSPredicate(format: "label CONTAINS[c] %@", part)).firstMatch }
  /// The top of Apple's bar at the foot.
  var foot: CGFloat { let t = app.tabBars.firstMatch; return t.exists ? t.frame.minY : 760 }
  /// Scrolls until it stands clear of the bar at the foot.
  func reach(_ what: String, _ most: Int = 9) -> XCUIElement? {
    for _ in 0..<most { let e = any(what); if e.exists && e.isHittable && e.frame.maxY < foot { return e }; drag(0.72, 0.45, slow: true) }
    return nil
  }
  func top() { for _ in 0..<5 { drag(0.35, 0.9) } }
  func pages(_ name: String, _ k: Int) { top(); shot(name + "-0"); for i in 1..<k { drag(0.8, 0.25, slow: true); shot("\(name)-\(i)") } }
  func small() {
    var r = Set<String>()
    top()
    for _ in 0..<4 { for e in app.buttons.allElementsBoundByIndex + app.switches.allElementsBoundByIndex where e.exists && e.isHittable && (e.frame.height < 44 || e.frame.width < 44) { r.insert("\(e.label.prefix(30)) \(Int(e.frame.width))x\(Int(e.frame.height))") }; drag(0.75, 0.35, slow: true) }
    say("SMALL " + r.sorted().joined(separator: " | "))
  }
  func test1Look() { guard start() else { return }; shot("top"); pages("day", 4); small(); say("BAR \(foot) of \(app.frame.height)") }
  func test2Task() {
    guard start() else { return }
    check("Task stands beside the name", app.buttons["Task, add one"].exists); press("Task, add one", 2); shot("task-sheet")
    let f = app.textFields.firstMatch.exists ? app.textFields.firstMatch : app.textViews.firstMatch
    if f.exists { f.tap(); Thread.sleep(forTimeInterval: 0.8); f.typeText("Buy dates"); Thread.sleep(forTimeInterval: 0.6); shot("task-typed") } else { check("a field to write in", false, words()) }
    press("Add task", 2.5); shot("task-added"); check("the new task is under Tasks", reach("Buy dates", 18) != nil, words()); shot("task-there")
  }
  func test3Tabs() {
    guard start() else { return }
    guard let r = reach("Routine ") else { check("the tabs are reached", false, words()); return }
    r.tap(); Thread.sleep(forTimeInterval: 1); _ = reach("Add to your routine"); shot("routine"); check("Routine shows its things", any("Add to your routine").exists)
    if any("Show ").exists { press("Show ", 1.2); shot("routine-all"); check("and all of them with one press", has("Show less", 3)) }
    top(); if let g = reach("Goals") { g.tap(); Thread.sleep(forTimeInterval: 1); shot("goals"); check("Goals has the intentions", has("Hold an intention", 3)) } else { check("Goals is reached", false) }
    _ = reach("Log something"); shot("foot"); if let l = reach("Log something") { check("the last row stands clear of the glass bar", l.frame.maxY < foot, "\(l.frame) \(foot)"); l.tap(); Thread.sleep(forTimeInterval: 1.5); shot("log"); check("Log something opens", app.buttons["Giving"].exists); shut() }
  }
  func test4Beyond() {
    guard start() else { return }
    check("Beyond the five stands under the prayers", reach("Beyond the five") != nil); shot("beyond")
    if reach("Before I sleep: ") != nil { press("Before I sleep: ", 1.6); shot("beyond-ticked"); check("ticked in place", any("Before I sleep: Done").exists, words()) }
    if let r = reach("Read on") { r.tap(); Thread.sleep(forTimeInterval: 4); shot("reader"); check("Read on opens the Quran", labelled("Al-Kahf").exists, words()) } else { check("Read on is reached", false) }
  }
  func test5OtherDay() {
    guard start() else { return }
    press("More ways to use the bar", 2.5); press("Yesterday", 2); shot("yesterday"); check("the page is yesterday’s", labelled("Ibadah yesterday").exists && !app.buttons["Task, add one"].exists, words()); pages("yesterday", 3)
    check("nothing of today on it", !any("Screen time").exists && !any("Goals").exists)
    top(); _ = reach("Before I sleep"); shot("yesterday-rows"); top()
    let b = app.buttons.matching(NSPredicate(format: "label == %@", "Back to today")).allElementsBoundByIndex.last; b?.tap(); Thread.sleep(forTimeInterval: 1.6); check("and back", app.buttons["Task, add one"].exists, words())
    press("More ways to use the bar", 2.5); press("Yesterday", 2); XCUIDevice.shared.press(.home); Thread.sleep(forTimeInterval: 3); app.activate(); Thread.sleep(forTimeInterval: 2); check("after a glance it is still yesterday", labelled("Ibadah yesterday").exists, words())
    XCUIDevice.shared.press(.home); Thread.sleep(forTimeInterval: 66); app.activate(); Thread.sleep(forTimeInterval: 3); check("after a minute away it is today", app.buttons["Task, add one"].exists, words()); shot("again")
  }
  func test6ScreenTime() {
    guard start() else { return }
    if reach("Screen time") != nil { shot("screen-time"); check("no time is made up", !labelled("so far today").exists, words()); if let t = reach("Take a look") { t.tap(); Thread.sleep(forTimeInterval: 3); shot("screen-page") } } else { say("NOTE no screen time on this iPhone") }
  }
  func test7Others() {
    if start("?data=fresh&at=10:50&go=%2Ftoday") { pages("new", 3) }
    if start("?data=long&at=15:50&go=%2Ftoday") { pages("full", 4) }
    if start("?data=rich&at=20:50&theme=dark&go=%2Ftoday") { pages("evening", 4) }
  }
  func test8Large() {
    app.launchEnvironment["UIPreferredContentSizeCategoryName"] = UIContentSizeCategory.accessibilityMedium.rawValue
    app.terminate(); app.launchArguments = ["-UIPreferredContentSizeCategoryName", "UICTContentSizeCategoryAccessibilityM", "-demo", "muhasabah://demo?data=rich&at=15:50&go=%2Ftoday"]; app.launch(); Thread.sleep(forTimeInterval: 12)
    if bar.waitForExistence(timeout: 45) { pages("large", 7) } else { check("large text: the bar is there", false, words()) }
  }
  func test9Dark() {
    XCUIDevice.shared.appearance = .dark
    if start() { pages("dark", 4); press("More ways to use the bar", 2.5); press("Yesterday", 2); pages("dark-yesterday", 2) }
    XCUIDevice.shared.appearance = .light
  }
}
