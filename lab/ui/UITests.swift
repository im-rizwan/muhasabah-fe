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
  let day = "?data=rich&at=15:50&go=%2Ftoday"
  func start() -> Bool { open(day, 14); if bar.waitForExistence(timeout: 45) { return true }; check("the bar is there", false, words()); return false }
  /// Where each thing stands, by sliding to it.
  func place(_ name: String) -> CGFloat? {
    let w = bar.frame.width
    for i in 0..<18 { let x = w * (CGFloat(i) + 0.5) / 18; at(x > 40 ? x - 25 : x + 25).press(forDuration: 0.02, thenDragTo: at(x), withVelocity: .default, thenHoldForDuration: 0); Thread.sleep(forTimeInterval: 0.35); if said().hasPrefix(name) { return x } }
    return nil
  }
  func test1Hands() {
    guard start() else { return }
    if let x = place("Drink water") {
      at(x).press(forDuration: 0.7, thenDragTo: at(x, -20), withVelocity: .slow, thenHoldForDuration: 0.4); Thread.sleep(forTimeInterval: 1); shot("filled")
      check("held and pulled up, water is filled", said().contains(" of 8 glasses") || said().contains("8 glasses"), said()); check("and it can be undone", app.buttons["Undo"].exists); press("Undo", 1)
    } else { check("water is there", false, said()) }
    let left = said().components(separatedBy: ". ").last ?? ""
    if let a = place("No phone before Fajr"), let b = place("Learn") {
      func prayed() -> Int { ["Fajr", "Dhuhr", "Asr", "Maghrib", "Isha"].filter { name in app.descendants(matching: .any).matching(NSPredicate(format: "label BEGINSWITH %@ OR label BEGINSWITH %@", "\(name): Prayed", "\(name): Made up")).firstMatch.exists }.count }
      let was = prayed(), c = place("Asr") ?? b
      func sweep() { at(a).press(forDuration: 0.7, thenDragTo: at(c), withVelocity: .slow, thenHoldForDuration: 0.4); Thread.sleep(forTimeInterval: 1.2) }
      sweep(); shot("asked"); check("a sweep asks how the prayers were prayed", has("How did you pray", 2), words()); press("Prayed later", 1.6); shot("answered"); check("one notice says all of it", any("things are done").exists || app.descendants(matching: .any).matching(NSPredicate(format: "label CONTAINS %@", "things are done, and")).firstMatch.exists, said()); press("Undo", 1.6); check("one Undo takes them back", said().hasSuffix(left) && prayed() == was, "\(left) / \(said()) \(was) \(prayed())")
      sweep(); press("Not now", 1.5); shot("not-answered"); check("closed without an answer no prayer is logged", prayed() == was && app.buttons["Undo"].exists, "\(was) \(prayed())"); press("Undo", 1.4)
      if let a2 = place("No phone before Fajr") { at(a2).press(forDuration: 0.7, thenDragTo: at(a2 + 75, 160), withVelocity: .slow, thenHoldForDuration: 0.4); Thread.sleep(forTimeInterval: 1); shot("carried"); check("held and taken down, it is moved for today, and nothing is done", app.buttons["Undo"].exists && said().hasSuffix(left) && any("No phone before Fajr is after").exists, said()); press("Undo", 1.2) }
    } else { check("the others are there", false, said()) }
  }
  func test2Days() {
    guard start() else { return }
    let w = bar.frame.width
    at(150).press(forDuration: 0.02, thenDragTo: at(4), withVelocity: .default, thenHoldForDuration: 0.1); Thread.sleep(forTimeInterval: 1.2); shot("yesterday"); check("slid on into yesterday", app.staticTexts["Yesterday"].exists, words())
    at(w - 150).press(forDuration: 0.02, thenDragTo: at(w - 4), withVelocity: .default, thenHoldForDuration: 0.1); Thread.sleep(forTimeInterval: 1.2); check("and back", !app.staticTexts["Yesterday"].exists, words())
    bar.pinch(withScale: 0.55, velocity: -1); Thread.sleep(forTimeInterval: 1.3); shot("pinched"); check("a pinch steps back", ["Seven days", "The last five weeks"].contains(any_.label), any_.label)
    if any_.label == "Seven days" { any_.pinch(withScale: 0.55, velocity: -1); Thread.sleep(forTimeInterval: 1.3) }; shot("weeks"); check("and on to the weeks", any_.label == "The last five weeks", any_.label)
    any_.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.45)).tap(); Thread.sleep(forTimeInterval: 1.8); shot("into"); check("a tap goes into a day", any_.label == "Your day" && app.buttons["Back to today"].exists, words()); press("Back to today", 1.2)
    press("More ways to use the bar", 1.2); shot("ways"); shut()
  }
  func test3Slides() {
    guard start() else { return }
    let w = bar.frame.width; var slid: [String] = [], ran: [String] = []
    for i in 0..<30 {
      let x = 25 + CGFloat((i * 47) % Int(w - 50)), far = 16 + CGFloat((i * 31) % 150), to = x + far < w - 8 ? x + far : max(24, x - far)
      at(x).press(forDuration: 0.02, thenDragTo: at(to, 54 + CGFloat(i % 4)), withVelocity: i % 2 == 0 ? .fast : .default, thenHoldForDuration: 0); Thread.sleep(forTimeInterval: 0.6)
      if close.exists || !bar.exists || app.buttons["Undo"].exists || app.buttons["Back to today"].exists { slid.append("\(i): \(words())"); shut(); _ = start() }
    }
    check("30 slides do nothing, \(slid.count) wrong", slid.isEmpty, slid.prefix(2).joined(separator: "; "))
    for i in 0..<15 {
      let x = 15 + CGFloat((i * 47) % Int(w - 30)); at(x).press(forDuration: 0.02, thenDragTo: at(x + CGFloat(i % 5), 54 - 20 - CGFloat((i * 29) % 200)), withVelocity: i % 2 == 0 ? .fast : .default, thenHoldForDuration: 0); Thread.sleep(forTimeInterval: 0.6)
      if close.exists { ran.append("\(i)"); shut() }; drag(0.4, 0.9)
    }
    check("15 scrolls from the bar open nothing, \(ran.count) wrong", ran.isEmpty)
  }
}
