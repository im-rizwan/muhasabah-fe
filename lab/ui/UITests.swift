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
  var hand = ""
  var day: String { "?data=rich&at=15:50&hand=\(hand)&go=%2Ftoday" }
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
    if let a = place("No phone before Fajr") {
      at(a).press(forDuration: 0.7, thenDragTo: at(a + 150), withVelocity: .slow, thenHoldForDuration: 0.4); Thread.sleep(forTimeInterval: 1); check("held and taken along, nothing is done", said().hasSuffix(left) && !app.buttons["Undo"].exists && !any("How did you pray").exists, said())
      if let a2 = place("No phone before Fajr") { at(a2).press(forDuration: 0.7, thenDragTo: at(a2 + 75, 160), withVelocity: .slow, thenHoldForDuration: 0.4); Thread.sleep(forTimeInterval: 1); shot("carried"); check("held and taken down, it is moved for today, and nothing is done", app.buttons["Undo"].exists && said().hasSuffix(left) && any("No phone before Fajr is after").exists, said()); press("Undo", 1.2) }
    } else { check("the others are there", false, said()) }
  }
  /// A thumb's own touches, the same ones as on Android (lab/thumbs.py).
  func test0Thumbs() {
    guard start() else { return }
    struct Touch: Decodable { let kind: String; let pts: [[Double]] }
    guard let d = FileManager.default.contents(atPath: "/tmp/lab/thumbs.json"), let all = try? JSONDecoder().decode([Touch].self, from: d) else { return check("the touches are there", false) }
    let newer = app.buttons.matching(NSPredicate(format: "label BEGINSWITH %@", "Options for")).firstMatch.exists
    let order = Array("PttttPtttPtttPtttP"), lead: Double = newer ? 16 : 0, f = bar.frame, w = Double(f.width) - lead
    let units = order.reduce(0.0) { $0 + ($1 == "P" ? 2.1 : 1) } + 0.62 * Double(order.count - 1), unit = min(19, w / units)
    let widths = order.map { ($0 == "P" ? 2.1 : 1) * unit }, gap = (w - widths.reduce(0, +)) / Double(order.count - 1)
    var x = lead; let mids = widths.map { v -> Double in let m = x + v / 2; x += v + gap; return m }
    var names: [String] = [], words: [String] = []
    for m in mids { at(CGFloat(m > 40 ? m - 25 : m + 25)).press(forDuration: 0.02, thenDragTo: at(CGFloat(m)), withVelocity: .default, thenHoldForDuration: 0); Thread.sleep(forTimeInterval: 0.4); let v = said(); names.append(v.components(separatedBy: ", ").first ?? ""); words.append(v) }
    say("the day: " + words.joined(separator: " | "))
    let open = words.indices.filter { words[$0].contains("When you") }, done = words.indices.filter { words[$0].contains(", Done.") }
    guard !open.isEmpty, !done.isEmpty else { return check("things to do and to undo are there", false) }
    func left() -> Int { Int((said().components(separatedBy: ". ").last ?? "").components(separatedBy: " ").first ?? "") ?? -1 }
    let was = left(), y0 = Double(f.minY); var ok = ["tap": 0, "up": 0, "down": 0], of = ok, how: [String] = []
    func play(_ k: Int, _ pts: [[Double]], look: String = "") -> String {
      let now = bar.frame, o = CGPoint(x: Double(now.minX) + mids[k], y: Double(now.minY) + 54), path = pts.map { [NSNumber(value: Double(o.x) + $0[0]), NSNumber(value: Double(o.y) + $0[1]), NSNumber(value: $0[2])] }
      if look.isEmpty { return playThumb(path) ?? "" }
      var e = ""; let end = expectation(description: "played"); DispatchQueue.global().async { e = playThumb(path) ?? ""; end.fulfill() }
      Thread.sleep(forTimeInterval: pts.last![2] / 1000 - 0.05); shot(look); wait(for: [end], timeout: 20); return e
    }
    func reset() { if app.buttons["Undo"].exists { app.buttons["Undo"].firstMatch.tap(); Thread.sleep(forTimeInterval: 0.9) }; if left() != was || app.buttons["Back to today"].exists || abs(Double(bar.frame.minY) - y0) > 2 { _ = start() } }
    if FileManager.default.fileExists(atPath: "/tmp/lab/why") {
      /// Held for .7 s and pulled up 100: with the thumb's own trembling up and down or along, told every 16.7 or 17.5 ms, and begun softly or at once
      func up(_ dx: Double, _ dy: Double, _ step: Double, _ soft: Bool) -> [[Double]] {
        var p: [[Double]] = [[0, 0, 0]], s: UInt64 = 9; func r() -> Double { s = s &* 6364136223846793005 &+ 1442695040888963407; return Double(s >> 40) / Double(1 << 24) * 2 - 1 }
        var t = step; while t <= 700 { let q = t / 700; p.append([dx * r(), 4 * (1 - (1 - q) * (1 - q)) + dy * r(), t]); t += step }
        while t <= 1100 { let q = (t - 700) / 400; p.append([dx * r() * 0.2, 4 - 100 * (soft ? q * q * (3 - 2 * q) : q), t]); t += step }; p.append([0, -96, 1240]); return p
      }
      for (name, pts) in [("as before", up(0, 0, 17.5, false)), ("each 16.7", up(0, 0, 16.7, false)), ("soft", up(0, 0, 17.5, true)), ("trembling up and down", up(0, 0.6, 17.5, false)), ("trembling along", up(0.6, 0, 17.5, false)), ("trembling both, soft", up(0.6, 0.6, 16.7, true)), ("the same again", up(0.6, 0.6, 16.7, true))] {
        let e = play(15, pts); Thread.sleep(forTimeInterval: 0.8)
        say("WHY \(name): \(left()) left, scrolled \(Int(Double(bar.frame.minY) - y0)) \(e)"); shut(); reset()
      }
      for way in ["", "again", "lock"] {
        hand = way; _ = start(); var n = 0, m = 0, no: [String] = []
        for (i, t) in all.enumerated() where t.kind != "tap" && i % 2 == 0 {
          let k = t.kind == "up" ? open[i % open.count] : done[i % done.count]; _ = play(k, t.pts); Thread.sleep(forTimeInterval: 0.7); m += 1; shut()
          let now = left(), moved = Int(Double(bar.frame.minY) - y0); if now == was + (t.kind == "up" ? -1 : 1) { n += 1 } else { no.append("\(t.kind) \(i) on \(names[k]): \(now) left, scrolled \(moved)") }
          reset()
        }
        say("WAY '\(way)': \(n) of \(m). " + no.joined(separator: "; "))
      }
      hand = ""; return
    }
    for (i, t) in all.enumerated() {
      let k = t.kind == "tap" ? (i * 7) % 13 : t.kind == "up" ? open[i % open.count] : done[i % done.count], e = play(k, t.pts)
      if !e.isEmpty { check("a touch can be played", false, e); return }
      Thread.sleep(forTimeInterval: t.kind == "tap" ? 0.9 : 0.6); of[t.kind]! += 1
      let sheet = close.exists, right = sheet && app.staticTexts[names[k]].exists, moved = Int(Double(bar.frame.minY) - y0)
      if t.kind == "tap" { if right { ok["tap"]! += 1 } else { how.append("tap \(i) on \(names[k]): \(sheet ? "another" : "nothing")") }; shut(); if moved != 0 { how.append("tap \(i) scrolled \(moved)"); reset() }; continue }
      if sheet { how.append("\(t.kind) \(i): a sheet"); shut(); continue }
      let now = left()
      if now == was + (t.kind == "up" ? -1 : 1) { ok[t.kind]! += 1 } else { how.append("\(t.kind) \(i) on \(names[k]): \(now) left, scrolled \(moved)") }
      if now != was || moved != 0 || app.buttons["Undo"].exists { reset() }
    }
    say("THUMBS \(newer ? "new" : "1.4.0"): " + ["tap", "up", "down"].map { "\($0) \(ok[$0]!) of \(of[$0]!)" }.joined(separator: ", ") + ". " + how.prefix(40).joined(separator: "; "))
    shot("after-thumbs")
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
