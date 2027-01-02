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
  func test1Kinds() {
    guard plan() else { return }; shot("routine"); say("rows \(rows().map { "\($0.0)@\(Int($0.1.midY))" })")
    for (what, dx, v, press, o) in [("quick", 0, 1600, 0.01, CGVector.zero), ("ordinary", 0, 500, 0.02, .zero), ("slow", 0, 60, 0.02, .zero), ("very slow", 0, 25, 0.02, .zero), ("slanted", -200, 400, 0.02, .zero), ("slow and slanted", -150, 70, 0.02, .zero), ("after a rest", 0, 400, 0.6, .zero), ("from the edge of the grip", 0, 400, 0.02, CGVector(dx: -18, dy: 14))] as [(String, CGFloat, CGFloat, TimeInterval, CGVector)] {
      let h = rows(); guard h.count > 4 else { check(what, false, "\(h.count) rows"); continue }
      let a = h[1], to = v < 30 ? h[2].1.midY + 10 : h[4].1.midY; pull(a.1, dx: dx, to: to, v, press: press, at: o); let y = stands(a.0) ?? -1
      check("\(what) drag", abs(y - to) < 62 && order() != h.map { $0.0 }, "\(a.0) let go at \(Int(to)), stands at \(Int(y))")
    }
    shot("after-the-kinds")
  }
  func test2Many() {
    guard plan() else { return }; var wrong: [String] = []
    for i in 0..<16 {
      let h = rows(); guard h.count > 3 else { wrong.append("\(i) no rows"); break }
      let a = h[(i * 7) % h.count], y = CGFloat(200 + (i * 137) % 470), o = CGVector(dx: CGFloat((i * 13) % 34 - 17), dy: CGFloat((i * 11) % 36 - 18)); pull(a.1, dx: -CGFloat((i * 41) % 160), to: y, [90, 250, 700, 1500][i % 4], at: o)
      let s = stands(a.0) ?? -1, l = order(); let end = (l.first == a.0 && y < s) || (l.last == a.0 && y > s); if abs(s - y) > 66 && !end { wrong.append("\(i) \(a.0) to \(Int(y)): \(Int(s))") }; if close.exists { wrong.append("\(i) opened"); shut() }
    }
    check("16 drags of every kind, \(wrong.count) wrong", wrong.isEmpty, wrong.prefix(4).joined(separator: "; "))
  }
  func test3NotDrags() {
    guard plan() else { return }; let was = order(); var wrong: [String] = []
    for i in 0..<24 { let before = order(); let up = i % 2 == 0, x = CGFloat(60 + (i * 37) % 220); point(x, up ? 560 : 330).press(forDuration: 0.02, thenDragTo: point(x + CGFloat(i), up ? 380 : 510), withVelocity: i % 4 < 2 ? .default : .slow, thenHoldForDuration: 0); Thread.sleep(forTimeInterval: 0.9); if close.exists { wrong.append("\(i) opened"); shut() }; let after = order(); let b = before.filter { after.contains($0) }, a = after.filter { before.contains($0) }; if a != b { wrong.append("\(i) \(up ? "up" : "down") \(i % 4 < 2 ? "ordinary" : "slow"): \(b) then \(a)"); shot("moved-\(i)") }; if up == false && i % 6 == 5 { guard plan() else { return } } }
    let now = order().filter { was.contains($0) }; check("24 scrolls that begin on a row move no row and open nothing", wrong.isEmpty, wrong.joined(separator: "; ") + " \(now)")
    guard plan() else { return }; var h = rows(); point(h[2].1.maxX + 24, h[2].1.midY).tap(); Thread.sleep(forTimeInterval: 0.9); check("a tap on the grip does nothing", !close.exists && order() == h.map { $0.0 })
    point(150, h[2].1.midY).tap(); check("a tap on the row opens it", close.waitForExistence(timeout: 4)); Thread.sleep(forTimeInterval: 0.8); shot("sheet"); shut()
    h = rows(); let to = h[3].1.midY; point(140, h[1].1.midY).press(forDuration: 0.6, thenDragTo: point(150, to), withVelocity: .slow, thenHoldForDuration: 0.2); Thread.sleep(forTimeInterval: 0.8); check("held on the row itself, it lifts too", abs((stands(h[1].0) ?? -1) - to) < 62 && !close.exists, "\(h[1].0) to \(Int(to)), stands at \(Int(stands(h[1].0) ?? -1))")
  }
  func test4Edges() {
    guard plan() else { return }; let h = rows(), a = h[0]; pull(a.1, to: app.frame.height - 110, 500, hold: 2.6); shot("after-the-foot"); let now = app.buttons.matching(NSPredicate(format: "label CONTAINS ', '")).allElementsBoundByIndex.filter { $0.frame.midY > 60 && $0.frame.midY < 700 }.compactMap { e in names.first { e.label.hasPrefix($0) } }
    check("near the foot the page goes on, with the row", now.contains(a.0) && !now.contains(h[1].0), "\(h.map { $0.0 }) then \(now)")
    if let r = rows().first(where: { $0.0 == a.0 }) { pull(r.1, to: 85, 500, hold: 3); shot("after-the-top"); let b = order(); check("and near the top it goes back", b.first == a.0, "\(b)") }
  }
  func test5Today() {
    guard plan("rich") else { return }; let h = rows(); guard let a = h.first(where: { $0.0 == "Istighfar" }) else { check("Istighfar is there", false); return }
    say("FILM \(Int(Date().timeIntervalSince1970))"); pull(a.1, to: h.last!.1.midY, 160, hold: 0.5); shot("dragged"); drag(0.7, 0.5, slow: true); let mine = order(); say("routine \(mine)")
    app.buttons["Today"].firstMatch.tap(); Thread.sleep(forTimeInterval: 2.5); drag(0.8, 0.2); drag(0.8, 0.4); shot("today")
    let seen = app.descendants(matching: .any).matching(NSPredicate(format: "label MATCHES %@", ".*: (Done|Not yet).*")).allElementsBoundByIndex.sorted { $0.frame.minY < $1.frame.minY }.compactMap { e in names.first { e.label.hasPrefix($0 + ":") } }
    var once: [String] = []; for s in seen where !once.contains(s) { once.append(s) }; let want = mine.filter { once.contains($0) }; check("Today has the same order", want.count > 2 && once.filter { want.contains($0) } == want, "\(once) / \(want)")
  }
}
