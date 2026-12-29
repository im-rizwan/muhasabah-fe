import XCTest

/// The Quran reader and the Qibla on a simulator, pressed as a person would.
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
    app.terminate(); app.launchArguments = ["-demo", "muhasabah://demo?data=rich&go=\(go)"]; app.launch(); Thread.sleep(forTimeInterval: wait)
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
    app.staticTexts.matching(NSPredicate(format: "label MATCHES %@", ".+, verse [0-9]+(, bookmarked)?(, read)?")).allElementsBoundByIndex.filter { $0.frame.minY > 40 && $0.frame.maxY < 860 }.sorted { $0.frame.minY < $1.frame.minY }.map { "\($0.label)@\(Int($0.frame.minY))" }
  }

  func test1Reading() {
    open("%2Fworship%3Fsection%3Dquran", 14); shot("worship-quran")
    press("Start reading", 3); shot("fatihah"); check("Al-Fatihah opens at its first verse", refs().first?.replacingOccurrences(of: ", read@", with: "@").hasPrefix("Al-Fatihah, verse 1@") ?? false, refs().joined(separator: " "))
    for _ in 0..<3 { drag(0.8, 0.3) }; shot("scrolled"); check("scrolling goes on", !(refs().first?.replacingOccurrences(of: ", read@", with: "@").hasPrefix("Al-Fatihah, verse 1@") ?? true), refs().joined(separator: " "))
    for _ in 0..<8 { drag(0.85, 0.1) }; shot("after-flings"); check("flings end on verses", !refs().isEmpty, refs().joined(separator: " "))

    open("%2Fquran%2Fread%2367%3A13.1"); shot("mulk-13"); check("opens at 67:13 exactly", refs().first?.replacingOccurrences(of: ", read@", with: "@").hasPrefix("Al-Mulk, verse 13@") ?? false, refs().joined(separator: " "))
    drag(0.3, 0.7, slow: true); shot("pulled-down"); say("after one slow pull: " + refs().joined(separator: " "))
    for _ in 0..<8 { drag(0.3, 0.8) }; Thread.sleep(forTimeInterval: 1.5); shot("far-above"); let a = refs(); Thread.sleep(forTimeInterval: 2); let b = refs()
    check("nothing moves by itself afterwards", a == b && !a.isEmpty, a.joined(separator: " ")); check("no jump to another surah", ["Al-Mulk", "At-Tahrim", "At-Talaq"].contains { a.first?.hasPrefix($0) ?? false }, a.first ?? "none")
  }
  func test2Sheets() {
    open("%2Fquran%2Fread%2367%3A13.1"); press("More for verse 13"); shot("verse-sheet"); press("Bookmark"); shot("bookmarked"); check("the verse says so", any("Al-Mulk, verse 13, bookmarked").waitForExistence(timeout: 4))
    Thread.sleep(forTimeInterval: 4); press("More for verse 13"); press("Write a private note", 2.5); shot("note-sheet")
    let field = app.textViews.firstMatch.exists ? app.textViews.firstMatch : app.textFields.firstMatch
    if field.waitForExistence(timeout: 4) { field.tap(); Thread.sleep(forTimeInterval: 1); field.typeText("He knows what I hide.") } else { check("the note's field", false) }
    shot("note-with-keyboard"); check("Save note is above the keyboard", app.buttons["Save note"].firstMatch.frame.maxY <= app.keyboards.firstMatch.frame.minY, "\(app.buttons["Save note"].firstMatch.frame) \(app.keyboards.firstMatch.frame)"); press("Save note", 2); shot("note-saved")
    press("How it looks"); shot("looks"); press("Show the translation"); shot("looks-arabic-alone"); press("Close"); shot("arabic-alone")
    check("the Arabic alone stays at Al-Mulk, page 563", any("Al-Mulk, Page 563").exists)
    for _ in 0..<3 { drag(0.3, 0.8) }; Thread.sleep(forTimeInterval: 1); shot("arabic-alone-up"); check("three pulls up are a few pages", ["562", "561", "560", "559"].contains { any("Al-Mulk, Page \($0)").exists || any("At-Tahrim, Page \($0)").exists })
    press("How it looks"); app.switches.firstMatch.tap(); Thread.sleep(forTimeInterval: 1); press("Close")
    open("%2Fquran%2Fread%232%3A282.1"); press("More for verse 282"); press("Write a private note", 2.5); shot("long-verse-note")
    let long = app.textViews.firstMatch.exists ? app.textViews.firstMatch : app.textFields.firstMatch
    if long.exists { long.tap(); Thread.sleep(forTimeInterval: 1.5); long.typeText("Write it down.") }; shot("long-verse-note-keyboard")
    let kb = app.keyboards.firstMatch.frame.minY, save = app.buttons["Save note"].firstMatch.frame
    check("the longest verse: Save note is above the keyboard", save.maxY <= kb && save.minY > 0, "\(save) keyboard \(kb)"); check("and so is what is typed", long.frame.maxY <= save.minY && long.frame.minY > 60, "\(long.frame)")
    open("%2Fquran%2Fread%2367%3A13.1", 8)
    open("%2Fquran%2Fbookmarks"); shot("bookmarks")
  }
  func numbers(_ t: String) -> [String] { Array(t.replacingOccurrences(of: "[0-9]+:", with: "", options: .regularExpression).components(separatedBy: CharacterSet.decimalDigits.inverted).filter { !$0.isEmpty }.suffix(2)) }
  func said(_ pattern: String) -> String { let e = app.descendants(matching: .any).matching(NSPredicate(format: "label MATCHES %@", pattern)).firstMatch; return e.exists ? e.label : "" }
  func read() { for _ in 0..<2 { Thread.sleep(forTimeInterval: 9); drag(0.75, 0.4, slow: true) }; Thread.sleep(forTimeInterval: 9) }
  func test0Leaving() {
    let page = "Read (verse )?[0-9].*", asks = "You read .*"
    open("%2Fworship%3Fsection%3Dquran", 14); press("Surahs", 2); press("67, Al-Mulk", 3); if refs().isEmpty { press("Al-Mulk", 3) }
    read(); var p = said(page); shot("the-page"); check("the page shows what counts", !p.isEmpty, p)
    press("Back", 1.5); shot("read-sheet"); check("Back asks exactly that", numbers(said(asks)) == numbers(p) && !p.isEmpty, "\(p); \(said(asks))"); press("Log it", 1.2); shot("logged"); Thread.sleep(forTimeInterval: 6)
    press("Carry on reading", 3); read(); p = said(page)
    app.coordinate(withNormalizedOffset: CGVector(dx: 0.0, dy: 0.5)).press(forDuration: 0.05, thenDragTo: app.coordinate(withNormalizedOffset: CGVector(dx: 0.9, dy: 0.5))); Thread.sleep(forTimeInterval: 2)
    shot("swiped-back"); check("after a swipe back the next page asks", numbers(said(asks)) == numbers(p) && !p.isEmpty, "\(p); \(said(asks))"); press("Log it", 1); shot("logged-at-the-foot"); check("one press logs it", !said(".*logged").isEmpty)
    open("%2Fquran%2Fread%2355%3A1.1"); read(); p = said(page); XCUIDevice.shared.press(.home); Thread.sleep(forTimeInterval: 3)
    open("%2Ftoday", 12); shot("app-closed"); check("the app was closed: Today asks", numbers(said(asks)) == numbers(p) && !p.isEmpty, "\(p); \(said(asks))"); press("You read", 2); shot("its-sheet"); press("Not now", 2); check("and Not now ends it", said(asks).isEmpty)
    open("%2Fquran%2Fread%2367%3A1.1"); drag(0.75, 0.55, slow: true); drag(0.75, 0.55, slow: true); let at = refs(); press("Back", 1.5); if !said(asks).isEmpty { press("Not now", 2) }; shot("slow-and-back"); say("SEEN slow and back: on screen \(at.joined(separator: " "))")
  }
  func test3Choosing() {
    open("%2Fquran%2Fchoose"); shot("choose"); press("Juz"); shot("choose-juz")
    let f = app.textFields.firstMatch; f.tap(); f.typeText("mulk"); Thread.sleep(forTimeInterval: 1); shot("typed-mulk")
    for (typed, name) in [("2:255", "Al-Baqarah, verse 255"), ("36:1", "Ya-Sin, verse 1"), ("114:1", "An-Nas, verse 1"), ("114:6", "An-Nas, verse 6"), ("2:255", "Al-Baqarah, verse 255")] {
      open("%2Fquran%2Fchoose", 7); let g = app.textFields.firstMatch; g.tap(); g.typeText(typed + "\n"); Thread.sleep(forTimeInterval: 3.5); shot("opened-" + typed.replacingOccurrences(of: ":", with: "-")); check("\(typed) opens at the top", refs().first?.replacingOccurrences(of: ", read@", with: "@").hasPrefix(name + "@") ?? false, refs().prefix(2).joined(separator: " "))
    }
    open("%2Fquran%2Fsearch"); let s = app.textFields.firstMatch; s.tap(); s.typeText("mercy"); Thread.sleep(forTimeInterval: 2); shot("search-words"); check("verses are found", any("Al-").exists)
  }
  func test4Qibla() {
    open("%2Fqibla"); shot("qibla-saved-city"); if press("Use my location", 3) { shot("qibla-asks")
      let phone = XCUIApplication(bundleIdentifier: "com.apple.springboard"), allow = phone.buttons["Allow While Using App"].firstMatch
      check("iPhone asks its own question", allow.waitForExistence(timeout: 6)); shot("iphone-asks"); if allow.exists { allow.tap() }; Thread.sleep(forTimeInterval: 5); shot("qibla-from-here"); check("from where they are", any("From where you are").exists) }
    open("%2Ftoday"); shot("today")
  }
}
