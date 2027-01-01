import XCTest

/// Routines beside the main one on a simulator, pressed as a person would.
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
  let PLAN = "&go=%2Fplan%3Fsection%3Droutine", TODAY = "&go=%2Ftoday"
  func go(_ what: String, _ data: String = "data=rich&at=15:50") { open("?" + data + what, 12) }
  @discardableResult func to(_ what: String, _ wait: TimeInterval = 1.5) -> Bool {
    guard let e = reach(what, 10) else { check("press \"\(what)\"", false, words()); shot("not-there"); return false }
    e.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.5)).tap(); Thread.sleep(forTimeInterval: wait); return true
  }
  func test1Today() {
    guard start() else { return }
    pages("today", 5); top(); _ = reach("Tahajjud"); shot("with-the-prayers"); check("Tahajjud stands by its name", any("Tahajjud").exists)
    to("Routine ", 1); _ = reach("Night cream"); shot("routine-tab"); check("Skin care stands by its name in the routine", any("Skin care").exists && any("Night cream").exists)
    to("Sunscreen: Not yet"); shot("ticked"); check("ticked in place", labelled("1 of 2 done").exists)
    to("Skin care, ", 1); shot("folded"); check("its name folds it", !any("Night cream").exists); to("Skin care, ", 1); check("and opens it", has("Night cream", 3))
  }
  func test2Plan() {
    go(PLAN); pages("plan", 4); top(); check("Main routine is named", reach("Main routine") != nil); check("Other routines too", reach("Other routines") != nil); _ = reach("Make another routine"); shot("others")
    to("Make another routine", 2); shot("make"); press("Make it"); shot("make-no-name"); check("it asks for a name", labelled("Give it a name").exists)
    let f = app.textFields.firstMatch; if f.exists { f.tap(); Thread.sleep(forTimeInterval: 0.8); f.typeText("Evening walk"); Thread.sleep(forTimeInterval: 0.6); shot("make-named") } else { check("a field to write in", false) }
    press("Make it", 3); shot("made"); check("made, and on with no last day", any("Turn it off").exists && labelled("Evening walk").exists, words())
    press("Add something", 2); shot("add")
  }
  func test3Dates() {
    go(PLAN); to("Skin care", 2); pages("its-page", 2); top(); to("On, Until you turn it off", 2); shot("dates"); press("40 days"); shot("forty"); press("Save its days", 2); shot("dated"); check("a last day given", labelled("On until").exists && !labelled("Until you turn it off").exists, words())
    press("Turn it off", 2); shot("off"); check("off, and what is in it kept", any("Turn it on").exists && any("Sunscreen").exists, words()); press("Turn it on", 2); check("on again", has("Turn it off", 3))
    to("Sunscreen", 2); shot("thing"); for _ in 0..<6 { if any("Which routine").exists && any("Which routine").isHittable { break }; drag(0.7, 0.45, slow: true) }
    check("which routine it is in can be changed there", any("Which routine").exists); shot("which"); press("Tahajjud", 1); shot("in-two"); press("Save", 2); shot("in-two-saved"); check("and says what else it is in", labelled("Also in Tahajjud").exists, words())
  }
  func test4Before() {
    guard start("?data=before&at=15:50&go=%2Ftoday") else { return }
    shot("back-note"); check("someone whose Travel took its place hears that the main one is back", has("Your main routine is back", 5), words()); pages("back", 4); go(PLAN, "data=before&at=15:50"); pages("back-plan", 3)
  }
  func test5Others() {
    if start("?data=long&at=15:50&go=%2Ftoday") { pages("full", 6) }
    if start() { press("More ways to use the bar", 1.4); press("Yesterday", 2); pages("yesterday", 4) }
    go(PLAN, "data=fresh&at=10:50"); pages("new-plan", 3)
  }
  func test6Large() {
    app.terminate(); app.launchArguments = ["-UIPreferredContentSizeCategoryName", "UICTContentSizeCategoryAccessibilityM", "-demo", "muhasabah://demo?data=rich&at=15:50&go=%2Ftoday"]; app.launch(); Thread.sleep(forTimeInterval: 12)
    if bar.waitForExistence(timeout: 45) { pages("large", 7) } else { check("large text: the bar is there", false, words()) }
  }
  func test7Dark() {
    XCUIDevice.shared.appearance = .dark
    if start("?data=rich&at=20:50&go=%2Ftoday") { pages("dark", 5) }; go(PLAN); pages("dark-plan", 3)
    XCUIDevice.shared.appearance = .light
  }
  /// Does a field keep every letter when they come as fast as a machine sends them? The same is asked of a field the app had before.
  func test8Typing() {
    func typed(_ name: String, _ f: XCUIElement, _ text: String) { Thread.sleep(forTimeInterval: 1.2); f.typeText(text); Thread.sleep(forTimeInterval: 1); let v = (f.value as? String) ?? ""; say("TYPED \(name): \(v == text ? "whole" : "LOST") \(v)") }
    let f = app.textFields.firstMatch
    for i in 0..<5 {
      go(PLAN); to("Make another routine", 2); if i % 2 == 0 { press("Make it") }; guard f.waitForExistence(timeout: 5) else { say("TYPED no field"); continue }; f.tap(); typed("routine name, \(i % 2 == 0 ? "after the error" : "fresh")", f, "Evening walk")
    }
    for _ in 0..<5 {
      guard start() else { continue }
      press("Task, add one", 2); let t = app.textFields.firstMatch.exists ? app.textFields.firstMatch : app.textViews.firstMatch; guard t.waitForExistence(timeout: 5) else { say("TYPED no task field"); continue }; t.tap(); typed("task, as before", t, "Evening walk")
    }
  }
}
