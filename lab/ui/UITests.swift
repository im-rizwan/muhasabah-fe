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
  var close: XCUIElement { app.buttons["Close"].firstMatch }
  func shut() { if close.exists { close.tap(); Thread.sleep(forTimeInterval: 0.8) } }
  let tabs = ["Today", "Plan", "Worship", "Rhythm"]
  func tab(_ name: String) -> XCUIElement { let b = app.tabBars.buttons[name].firstMatch; return b.exists ? b : app.buttons[name].firstMatch }
  func page() -> String { tabs.first { tab($0).isSelected } ?? "none" }
  func mark(_ line: String) { if let h = FileHandle(forWritingAtPath: "/tmp/lab/shots/marks.txt") { h.seekToEndOfFile(); h.write((line + "\n").data(using: .utf8)!); h.closeFile() } }
  func glide(_ a: XCUICoordinate, _ z: XCUICoordinate, _ v: XCUIGestureVelocity = .default, hold: TimeInterval = 0) { a.press(forDuration: 0.03, thenDragTo: z, withVelocity: v, thenHoldForDuration: hold); Thread.sleep(forTimeInterval: 0.7) }
  func mid(_ e: XCUIElement, _ dx: CGFloat = 0.5, _ dy: CGFloat = 0.5) -> XCUICoordinate { app.coordinate(withNormalizedOffset: .zero).withOffset(CGVector(dx: e.frame.minX + e.frame.width * dx, dy: e.frame.minY + e.frame.height * dy)) }
  func start(_ go: String) -> Bool { open("?data=rich&at=15:50&go=" + go.replacingOccurrences(of: "/", with: "%2F"), 13); if tab("Today").waitForExistence(timeout: 45) { return true }; check("the bar is there", false, words()); return false }
  func test0Looks() {
    for (name, q, more) in [("light", "look=glass", []), ("capsule-light", "look=capsule", []), ("large-text", "look=glass", ["-UIPreferredContentSizeCategoryName", "UICTContentSizeCategoryAccessibilityL"])] as [(String, String, [String])] {
      app.terminate(); app.launchArguments = ["-demo", "muhasabah://demo?data=rich&at=15:50&go=%2Ftoday&" + q] + more; app.launch(); _ = tab("Today").waitForExistence(timeout: 60); Thread.sleep(forTimeInterval: 9); shot("bar-" + name)
      let k = tab("Quick"); say("\(name): Today \(tab("Today").frame), Rhythm \(tab("Rhythm").frame), Quick \(k.exists ? "\(k.frame) label \(k.label) kind \(k.elementType.rawValue) value \(k.value ?? "none")" : "missing"); search there: \(app.tabBars.buttons["Search"].exists), search fields \(app.searchFields.count)")
    }
  }
  func test1Bar() {
    guard start("/today") else { return }
    say("bar \(app.tabBars.count) of Apple’s, Today at \(tab("Today").frame), Quick at \(tab("Quick").frame)")
    mark("-- slow glide Today to Rhythm"); glide(mid(tab("Today")), mid(tab("Rhythm")), .slow, hold: 0.4); shot("glided"); check("let go on Rhythm, Rhythm opens", page() == "Rhythm", page())
    mark("-- tap Plan"); tab("Plan").tap(); Thread.sleep(forTimeInterval: 1); check("a tap opens Plan", page() == "Plan", page())
    mark("-- glide Plan to Worship"); glide(mid(tab("Plan")), mid(tab("Worship")), .slow); check("let go on Worship", page() == "Worship", page())
    mark("-- glide off the bar"); glide(mid(tab("Worship")), app.coordinate(withNormalizedOffset: CGVector(dx: 0.2, dy: 0.6)), .slow); say("let go high over the bar, it is on \(page())"); shot("off")
    mark("-- counted")
    var wrong: [String] = []
    for i in 0..<40 {
      let a = tabs[(i * 7) % 4], z = tabs[(i * 5 + 1 + i / 4) % 4]; if a == z { continue }
      let was = page(); glide(mid(tab(a), 0.3 + CGFloat(i % 5) * 0.1, 0.4), mid(tab(z), 0.35 + CGFloat(i % 4) * 0.1, 0.5), i % 2 == 0 ? .fast : .default); if page() != z { wrong.append("\(i): \(a) to \(z) is \(page()), was \(was)") }
    }
    check("glides on the bar, \(wrong.count) wrong", wrong.isEmpty, wrong.prefix(4).joined(separator: "; "))
    onQuick("Apple’s bar", 24)
    mark("-- tap Quick"); tab("Quick").tap(); Thread.sleep(forTimeInterval: 1.5); shot("quick"); check("a tap on Quick opens it", any("Qibla").exists, words())
  }
  func pick(_ go: String, _ names: [String], _ what: String, _ said: (() -> Int)? = nil) {
    open("?data=rich&at=15:50&go=" + go.replacingOccurrences(of: "/", with: "%2F"), 13); _ = any(names[0]).waitForExistence(timeout: 45); Thread.sleep(forTimeInterval: 1)
    let e = names.map { n in app.descendants(matching: .any).matching(NSPredicate(format: "label == %@", n)).allElementsBoundByIndex.first { $0.frame.minY > 60 && $0.frame.maxY < 760 && $0.frame.width > 10 } }
    guard e.allSatisfy({ $0 != nil }) else { check("\(what) is there", false, app.debugDescription.prefix(1500).description); shot("missing"); return }
    let f = e.map { $0!.frame }; func at(_ i: Int, _ dx: CGFloat = 0.5, _ dy: CGFloat = 0.5) -> XCUICoordinate { app.coordinate(withNormalizedOffset: .zero).withOffset(CGVector(dx: f[i].minX + f[i].width * dx, dy: f[i].minY + f[i].height * dy)) }
    func on() -> Int { if let said { return said() }; return names.firstIndex { n in app.descendants(matching: .any).matching(NSPredicate(format: "label == %@ AND (selected == true OR value == '1' OR value CONTAINS[c] 'checked')", n)).firstMatch.exists } ?? -1 }
    var wrong: [String] = []; glide(at(0), at(names.count - 1), .slow, hold: 0.3); shot(what); say("\(what): on \(on()) after a glide to \(names.count - 1)")
    for i in 0..<18 { let a = (i * 5) % names.count, z = (i * 3 + 1) % names.count; if a == z { continue }; glide(at(a), at(z, 0.35 + CGFloat(i % 4) * 0.1), i % 2 == 0 ? .fast : .default); let n = on(); if n != z { wrong.append("\(i): \(a) to \(z) is \(n)") } }
    let was = on(); for i in 0..<6 { glide(at(i % names.count), app.coordinate(withNormalizedOffset: .zero).withOffset(CGVector(dx: f[i % names.count].midX + 6, dy: f[i % names.count].midY + (i % 2 == 0 ? 220 : -120)))); if on() != was { wrong.append("scroll \(i): \(was) to \(on())") } }
    check("\(what): 18 glides and 6 scrolls, \(wrong.count) wrong", wrong.isEmpty, wrong.prefix(4).joined(separator: "; "))
  }
  func onQuick(_ what: String, _ times: Int) {
    var opened: [String] = [], went: [String: Int] = [:]
    for i in 0..<times {
      let from = tabs[i % 4]; tab(from).tap(); Thread.sleep(forTimeInterval: 0.4); let was = page()
      glide(mid(tab(from)), mid(tab("Quick"), 0.3 + CGFloat(i % 3) * 0.2), i % 2 == 0 ? .fast : .default)
      if close.exists || any("Find anything").exists { opened.append("\(i) from \(from)"); shot("quick-wrong"); shut() } else { went["\(was) to \(page())", default: 0] += 1 }
    }
    check("\(what): let go on Quick \(times) times, opened \(opened.count)", opened.isEmpty, "\(opened.prefix(4)) \(went)")
  }
  func test6Capsule() {
    app.terminate(); app.launchArguments = ["-demo", "muhasabah://demo?data=rich&at=15:50&go=%2Ftoday&look=capsule"]; app.launch(); Thread.sleep(forTimeInterval: 13)
    guard tab("Today").waitForExistence(timeout: 45) else { check("the capsule is there", false, words()); return }
    say("capsule: Today \(tab("Today").frame), Quick \(tab("Quick").frame) label \(tab("Quick").label)")
    mark("-- capsule, slow glide Today to Rhythm"); glide(mid(tab("Today")), mid(tab("Rhythm")), .slow, hold: 0.4); check("capsule: let go on Rhythm", page() == "Rhythm", page())
    mark("-- capsule, off"); glide(mid(tab("Rhythm")), app.coordinate(withNormalizedOffset: CGVector(dx: 0.2, dy: 0.6)), .slow); check("capsule: let go high over it, nothing changes", page() == "Rhythm", page())
    mark("-- capsule, counted")
    var wrong: [String] = []
    for i in 0..<30 {
      let a = tabs[(i * 7) % 4], z = tabs[(i * 5 + 1 + i / 4) % 4]; if a == z { continue }
      let was = page(); glide(mid(tab(a), 0.3 + CGFloat(i % 5) * 0.1, 0.4), mid(tab(z), 0.35 + CGFloat(i % 4) * 0.1, 0.5), i % 2 == 0 ? .fast : .default); if page() != z { wrong.append("\(i): \(a) to \(z) is \(page()), was \(was)") }
    }
    check("capsule: glides, \(wrong.count) wrong", wrong.isEmpty, wrong.prefix(4).joined(separator: "; "))
    onQuick("capsule", 12)
    mark("-- capsule, tap Quick"); tab("Quick").tap(); Thread.sleep(forTimeInterval: 1.5); check("capsule: a tap opens Quick", any("Find anything").exists, words())
  }
  func test7Dark() {
    for look in ["glass", "capsule"] {
      app.terminate(); app.launchArguments = ["-demo", "muhasabah://demo?data=rich&at=15:50&go=%2Ftoday&look=" + look]; app.launch(); _ = tab("Today").waitForExistence(timeout: 60); Thread.sleep(forTimeInterval: 9); shot("dark-" + look)
      if look == "glass" { glide(mid(tab("Today")), mid(tab("Plan")), .slow, hold: 0.3); shot("dark-plan"); check("dark: let go on Plan", page() == "Plan", page()) }
    }
  }
  func test2Plan() { pick("/plan", ["Routine", "Tasks", "Goals", "Intentions"], "Plan’s sections") }
  func test3Rhythm() { pick("/rhythm", ["Week", "Month", "Year"], "Rhythm’s period", { self.app.staticTexts["2026"].exists ? 2 : self.app.staticTexts["December 2026"].exists ? 1 : 0 }) }
  func test4Quran() { pick("/quran/choose", ["Surahs", "Juz", "Pages"], "choosing in the Quran", { self.any("Al-Fatihah").exists ? 0 : self.any("Page 1").exists && self.any("Page 2").exists ? 2 : 1 }) }
  func test5Clip() {
    guard start("/today") else { return }
    try? "go".write(toFile: "/tmp/lab/film", atomically: true, encoding: .utf8); Thread.sleep(forTimeInterval: 2)
    glide(mid(tab("Today")), mid(tab("Rhythm")), .slow, hold: 0.4); Thread.sleep(forTimeInterval: 0.8); glide(mid(tab("Rhythm")), mid(tab("Plan")), .slow, hold: 0.3); Thread.sleep(forTimeInterval: 0.8)
    let r = any("Routine"), g = any("Goals"); if r.exists && g.exists { glide(mid(r), mid(g), .slow, hold: 0.3) }; Thread.sleep(forTimeInterval: 1.2)
    try? "stop".write(toFile: "/tmp/lab/film", atomically: true, encoding: .utf8); Thread.sleep(forTimeInterval: 2)
  }
}
