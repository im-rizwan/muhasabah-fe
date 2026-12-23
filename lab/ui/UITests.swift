import XCTest

/// Real reminders on a simulator, pressed as a person would. The clock and the app's files are looked after by lab/ios_helper.py.
final class UITests: XCTestCase {
  let app = XCUIApplication(bundleIdentifier: "com.muhasabah.app")
  let phone = XCUIApplication(bundleIdentifier: "com.apple.springboard")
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
  /// Asks the helper on the Mac; its answer comes back as text.
  @discardableResult func ask(_ command: String) -> String {
    try? FileManager.default.removeItem(atPath: "/tmp/lab/answer")
    try? command.write(toFile: "/tmp/lab/ask", atomically: true, encoding: .utf8)
    for _ in 0..<400 {
      if let a = try? String(contentsOfFile: "/tmp/lab/answer", encoding: .utf8) { return a }
      Thread.sleep(forTimeInterval: 0.3)
    }
    return "no answer"
  }
  func open(_ query: String) {
    app.terminate()
    app.launchArguments = ["-demo", "muhasabah://demo?\(query)"]
    app.launch(); Thread.sleep(forTimeInterval: 10)
  }
  func banner(_ words: String, _ wait: TimeInterval) -> XCUIElement? {
    let match = NSPredicate(format: "label CONTAINS[c] %@", words)
    let el = phone.descendants(matching: .any).matching(match).firstMatch
    return el.waitForExistence(timeout: wait) ? el : nil
  }
  /// The simulator's own scheduler doesn't notice its clock being moved, so the clock goes first,
  /// the app sets its reminders again, and is closed before the reminder is due.
  func due(_ item: String) {
    say("clock: " + ask("before \(item) 180"))
    open("data=rich")
    say("waiting with iOS: " + ask("pending"))
    XCUIDevice.shared.press(.home); Thread.sleep(forTimeInterval: 1); app.terminate()
    ask("forget")
  }
  /// A banner stays five seconds, less than a slow Mac needs to look at it twice: pressed where it is, else in the list of notifications.
  func hold(_ words: String, _ button: String) {
    phone.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.1)).press(forDuration: 1.3)
    if phone.buttons[button].firstMatch.waitForExistence(timeout: 4) { return }
    say("not in the banner any more: from the list")
    XCUIDevice.shared.press(.home); Thread.sleep(forTimeInterval: 1)
    phone.coordinate(withNormalizedOffset: CGVector(dx: 0.2, dy: 0.0)).press(forDuration: 0.1, thenDragTo: phone.coordinate(withNormalizedOffset: CGVector(dx: 0.2, dy: 0.8)))
    Thread.sleep(forTimeInterval: 2); shot("list")
    if let el = banner(words, 10) { el.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.5)).press(forDuration: 1.3) }
  }
  func press(_ label: String) -> Bool {
    let b = phone.buttons[label].firstMatch
    guard b.waitForExistence(timeout: 6) else { return false }
    b.tap(); return true
  }

  func testReminders() {
    open("data=typical&account=new&go=%2Fonboarding%2Freminders"); shot("onboarding")
    open("data=rich"); shot("today-offer")
    let offer = app.buttons["Turn on reminders"].firstMatch; check("the offer is on Today", offer.waitForExistence(timeout: 90)); if offer.exists { offer.tap() }; Thread.sleep(forTimeInterval: 2); shot("iphone-asks")
    let allow = phone.buttons["Allow"].firstMatch
    check("iPhone asks its own question", allow.waitForExistence(timeout: 40)); if allow.exists { allow.tap() }
    Thread.sleep(forTimeInterval: 4); shot("today-after")
    for _ in 0..<20 where ask("plan").hasPrefix("0 ") { Thread.sleep(forTimeInterval: 3) }
    say("plan: " + ask("plan"))

    due("2026-12-14/ASR")
    check("the app is closed", app.state == .notRunning, "\(app.state.rawValue)")
    let asr = banner("Have you prayed Asr", 320)
    check("Asr came by itself, app closed", asr != nil); shot("asr-banner")
    hold("Have you prayed Asr", "Prayed"); Thread.sleep(forTimeInterval: 1.5); shot("asr-buttons")
    check("Prayed can be pressed", press("Prayed")); say("taken after: " + ask("left free") + ", app state \(app.state.rawValue)"); Thread.sleep(forTimeInterval: 6)
    let sent = ask("sent wait"); say("sent: " + sent)
    check("the server got it once, without the app on screen", sent.components(separatedBy: "POST /tracking/prayers/daily").count == 2 && sent.contains("ASR") && app.state != .runningForeground, "app state \(app.state.rawValue)")
    check("the phone let go of the answer", ask("taps") == "0")

    if ask("short") == "1" { return }
    due("2026-12-14/MAGHRIB")
    let maghrib = banner("Have you prayed Maghrib", 320); check("Maghrib came", maghrib != nil)
    hold("Have you prayed Maghrib", "Not yet"); check("Not yet can be pressed", press("Not yet")); Thread.sleep(forTimeInterval: 5)
    let nudge = ask("nudge"); check("Not yet makes one nudge, and logs nothing", nudge.hasPrefix("2026-12-14T") && ask("sent").isEmpty, nudge)
    due("nudge")
    let still = banner("still time for Maghrib", 320); check("the nudge came", still != nil); shot("maghrib-nudge")
    hold("still time for Maghrib", "Prayed"); check("and can be answered", press("Prayed")); say("taken after: " + ask("left free") + ", app state \(app.state.rawValue)"); Thread.sleep(forTimeInterval: 6)
    let second = ask("sent wait"); say("sent: " + second); check("Maghrib reached the server", second.contains("MAGHRIB"))

    due("2026-12-14/ISHA"); _ = banner("Have you prayed Isha", 320)
    due("2026-12-14/evening"); let night = banner("Your evening", 320); check("the evening asks", night != nil); shot("evening-banner"); Thread.sleep(forTimeInterval: 8)
    let top = phone.coordinate(withNormalizedOffset: CGVector(dx: 0.2, dy: 0.0)); top.press(forDuration: 0.1, thenDragTo: phone.coordinate(withNormalizedOffset: CGVector(dx: 0.2, dy: 0.8)))
    Thread.sleep(forTimeInterval: 2); shot("notification-centre")
    XCUIDevice.shared.press(.home); Thread.sleep(forTimeInterval: 1)

    open("data=rich&go=%2Fsettings%2Freminders"); shot("settings")
    for i in 2...4 { app.swipeUp(); Thread.sleep(forTimeInterval: 1.5); shot("settings-\(i)") }
    open("data=rich&go=%2Fway-back"); shot("way-back")
  }
}
