import XCTest

/// Signing up with every answer the server can give, on a simulator, pressed as a person would.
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
  func has(_ part: String, _ wait: TimeInterval = 7) -> Bool { any(part).waitForExistence(timeout: wait) }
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
  func email() -> String { app.textFields.firstMatch.value as? String ?? "" }
  func form(_ who: String) {
    app.terminate(); app.launch(); Thread.sleep(forTimeInterval: 5)
    // Whatever the last one left: the code page, Sign in, or the opening pages
    if has("Change email", 2) { press("Change email") } else if has("Skip", 1) { press("Skip"); press("Create account") } else { hide(); press("Create an account") }
    if has("How old are you?") { press("18 or over"); press("Continue") }
    let e = app.textFields.firstMatch; e.tap(); if let old = e.value as? String, old.contains("@"), !old.contains("you@") { e.typeText(String(repeating: XCUIKeyboardKey.delete.rawValue, count: old.count)) }
    slow("\(who)@lab.example"); let p = app.secureTextFields.firstMatch; p.tap(); Thread.sleep(forTimeInterval: 1); slow("Quiet-dawn24"); hide()
    let boxes = app.descendants(matching: .any).matching(NSPredicate(format: "label CONTAINS %@ AND label CONTAINS %@", "18", "agree"))
    if var box = seen(boxes) { if box.frame.maxY > 800 { app.swipeUp(velocity: .slow); Thread.sleep(forTimeInterval: 1); box = seen(boxes) ?? box }; middle(box); Thread.sleep(forTimeInterval: 0.5) }
    if who == "has" { shot("typed") }
    press("Create account", 3); notNow()
  }
  /// A letter at a time, as a finger does: all at once, the simulator mixes them up
  func slow(_ text: String) { for c in text { app.typeText(String(c)); Thread.sleep(forTimeInterval: 0.12) } }
  func code(_ c: String) {
    // Its field can't be seen, only its boxes
    for _ in 0..<4 where !app.keyboards.firstMatch.exists { app.coordinate(withNormalizedOffset: CGVector(dx: 0.115, dy: 0.389)).tap(); _ = app.keyboards.firstMatch.waitForExistence(timeout: 4) }
    if !app.keyboards.firstMatch.exists { return check("the code can be typed", false) }
    slow(c); Thread.sleep(forTimeInterval: 3)
  }
  func skipped1() {
    form("has"); check("it says so on the page", has("You already have an account")); shot("taken"); check("what was typed is there", email() == "has@lab.example")
    press("Sign in"); check("Sign in has the address", has("Welcome back") && email() == "has@lab.example"); shot("sign-in")
    for e in app.descendants(matching: .any).matching(NSPredicate(format: "label == %@", "Back")).allElementsBoundByIndex { say("    Back: \(e.elementType.rawValue) \(e.frame) hittable \(e.isHittable)") }
    press("Back"); if !has("You already have an account") { shot("back-once"); say("    Back once wasn't enough"); press("Back") }
    check("Back: the page as it was", has("You already have an account")); shot("back")
    press("Forgot password?"); check("Forgot has it too", has("Reset your password") && email() == "has@lab.example"); shot("forgot"); press("Sign in"); check("from there to Sign in", has("Welcome back"))
    form("quiet"); check("201 for an address: the code page", has("No code in the email?")); shot("code-keyboard"); hide(); shot("code")
    code("111111"); check("a wrong code says what to do", has("That code isn")); hide(); shot("wrong")
    app.terminate(); app.launch(); Thread.sleep(forTimeInterval: 5); check("closed and opened again: the code page", has("quiet@lab.example")); hide(); shot("again")
    check("too old", has("This code has expired", 95)); shot("expired"); press("Send a new code", 3); check("a new one", has("New code sent")); hide(); shot("resent")
    press("Sign in"); check("Sign in from the code page", has("Welcome back")); press("Back"); press("Change email"); check("Change email", has("How old are you?")); app.terminate(); app.launch(); check("and then it opens on Sign in", has("Welcome back", 12)); shot("left")
    form("done"); code("123456"); check("confirmed already", has("Your email is already confirmed")); shot("confirmed")
    form("lost"); code("123456"); check("no answer", has("Couldn", 15)); hide(); shot("no-answer"); Thread.sleep(forTimeInterval: 6); press("Confirm email", 3); check("it may have worked", has("may be confirmed already")); hide(); shot("maybe")
    form("old"); hide(); Thread.sleep(forTimeInterval: 6); press("Send a new code", 3); check("run out", has("This sign-up has run out")); shot("run-out"); press("Create your account again"); check("begins again", has("Create your account") && email() == "old@lab.example")
    form("full"); hide(); Thread.sleep(forTimeInterval: 6); press("Send a new code", 3); check("no more emails", has("any more emails today")); shot("no-emails")
  }
  func skipped2() {
    form("has"); shot("taken"); app.swipeUp(); Thread.sleep(forTimeInterval: 1); shot("taken-below"); form("quiet"); hide(); shot("code"); app.swipeUp(); Thread.sleep(forTimeInterval: 1); shot("code-below")
  }
  func mark(_ w: String) { let u = "http://localhost:3611/saw?" + w.addingPercentEncoding(withAllowedCharacters: .alphanumerics)!; _ = try? String(contentsOf: URL(string: u)!, encoding: .utf8) }
  func at(_ x: Double, _ y: Double, _ held: Double = 0) { let c = app.coordinate(withNormalizedOffset: .zero).withOffset(CGVector(dx: x, dy: y)); if held > 0 { c.press(forDuration: held) } else { c.tap() }; Thread.sleep(forTimeInterval: 4) }
  func test3() {
    guard look == "light" else { return }
    for held in [0, 0.12] {
      mark("ROUND held \(held)"); form("has"); mark("press Sign in"); press("Sign in", 5); shot("signin")
      for n in 1...3 where has("Welcome back", 1) { mark("tap Back \(n)"); at(54, 93, held); shot("after-back-\(n)") }
      mark("press Forgot"); if has("You already have an account", 1) { press("Forgot password?", 5); for n in 1...3 where has("Reset your password", 1) { mark("tap Back from Forgot \(n)"); at(54, 93, held) } }
    }
    form("quiet"); Thread.sleep(forTimeInterval: 3); mark("CODE keyboard is \(app.keyboards.firstMatch.exists)")
    for held in [0, 0.12] {
      mark("swipe down"); app.swipeDown(velocity: .fast); Thread.sleep(forTimeInterval: 2); mark("keyboard is \(app.keyboards.firstMatch.exists)")
      if app.keyboards.firstMatch.exists { mark("tap the title"); at(100, 200); mark("keyboard is \(app.keyboards.firstMatch.exists)") }
      for x in [46.0, 230.0, 340.0] { mark("tap box at \(x), held \(held)"); at(x, 340, held); mark("keyboard is \(app.keyboards.firstMatch.exists)"); shot("box") ; if app.keyboards.firstMatch.exists { break } }
      if app.keyboards.firstMatch.exists { slow("12"); shot("typed-12") }
    }
  }
}
