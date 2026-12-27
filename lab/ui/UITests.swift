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
    let late = ask("now"); if late.contains("POST /tracking/prayers") { say("FAIL sent before it was asked: " + late) }
    ask("forget")
  }
  /// What decides: each answer given with the app closed is there once the app is opened, exactly once, and still once after another start.
  func once(_ name: String, _ prayer: String, _ day: String, _ query: String, opens: Bool = true) {
    let closed = ask("count \(prayer) \(day) 0"); if opens { open(query) }
    let first = ask("count \(prayer) \(day) 60"), left = ask("taps"); shot("once-\(prayer)-\(day)")
    open(query); let again = ask("count \(prayer) \(day) 1")
    check("ONCE \(name): opened, the answer is there exactly once", first == "1" && left == "0", "with the app closed \(closed), after opening \(first), still waiting \(left)")
    check("ONCE \(name): and after one more start", again == "1", again); say("all of it: " + ask("now"))
  }
  func today(_ name: String) {
    let row = app.descendants(matching: .any).matching(NSPredicate(format: "label BEGINSWITH %@ AND label CONTAINS %@", name, "Prayed"))
    check("today shows \(name) as prayed", row.firstMatch.waitForExistence(timeout: 12))
  }
  func press(_ label: String) -> Bool {
    let b = phone.buttons[label].firstMatch
    guard b.waitForExistence(timeout: 6) else { return false }
    b.tap(); return true
  }

  /// A prayer's beginning: said by itself with the app closed, and answered there.
  func testCalls() {
    open("data=rich"); check("the app is there", app.buttons["Turn on reminders"].firstMatch.waitForExistence(timeout: 240)); shot("today")
    app.buttons["Turn on reminders"].firstMatch.tap()
    let allow = phone.buttons["Allow"].firstMatch; if allow.waitForExistence(timeout: 6) { allow.tap() }
    Thread.sleep(forTimeInterval: 4); say("plan: " + ask("plan"))
    open("data=rich&go=%2Fsettings%2Freminders"); shot("settings")
    let fajr = app.switches["Fajr begins"].firstMatch; for _ in 0..<3 where !fajr.isHittable { app.swipeUp() }
    fajr.tap(); Thread.sleep(forTimeInterval: 2); shot("settings-fajr"); check("Fajr can be chosen", (fajr.value as? String) == "1", "\(fajr.value ?? "")")
    check("nothing about minutes on an iPhone", !app.staticTexts["Have them come to the minute"].exists)
    due("2026-12-14/ASR/begins")
    let asr = banner("time for Asr", 320); check("Asr is called by itself, app closed", asr != nil); shot("asr-begins")
    asr?.press(forDuration: 1.3); Thread.sleep(forTimeInterval: 1); shot("asr-buttons"); check("Prayed can be pressed", press("Prayed")); say("taken after: " + ask("left")); Thread.sleep(forTimeInterval: 6)
    let sent = ask("sent"); say("sent: " + sent); check("the call logs the prayer, app closed", sent.components(separatedBy: "POST /tracking/prayers/daily").count == 2 && sent.contains("ASR") && app.state != .runningForeground)
    once("Asr, from the call", "ASR", "2026-12-14", "data=rich"); ask("forget")
    due("2026-12-15/FAJR/begins"); let night = banner("time for Fajr", 320); check("Fajr is called in quiet hours, chosen", night != nil); shot("fajr-begins")
  }

  func hold(_ words: String, _ button: String, _ wait: TimeInterval = 320) -> Bool {
    guard let b = banner(words, wait) else { say("no banner: " + words); return false }
    shot(button.replacingOccurrences(of: " ", with: "-") + "-asked"); b.press(forDuration: 1.3); Thread.sleep(forTimeInterval: 1); shot(button.replacingOccurrences(of: " ", with: "-") + "-buttons")
    return press(button)
  }
  /// The most of them, a second question after the first, and one question for the whole day.
  func testLevels() {
    open("data=rich"); app.buttons["Turn on reminders"].firstMatch.tap()
    let allow = phone.buttons["Allow"].firstMatch; if allow.waitForExistence(timeout: 6) { allow.tap() }
    Thread.sleep(forTimeInterval: 4); open("data=rich&go=%2Fsettings%2Freminders"); shot("settings")
    let most = app.radioButtons.matching(NSPredicate(format: "label BEGINSWITH 'Always with you'")).firstMatch
    let any = app.descendants(matching: .any).matching(NSPredicate(format: "label BEGINSWITH 'Always with you'")).firstMatch; _ = any.waitForExistence(timeout: 120)
    for _ in 0..<3 where !(most.exists ? most : any).isHittable { app.swipeUp() }
    (most.exists ? most : any).tap(); Thread.sleep(forTimeInterval: 3); shot("settings-always"); say("plan: " + ask("plan"))
    for i in 2...4 { app.swipeUp(); Thread.sleep(forTimeInterval: 1.2); shot("settings-\(i)") }
    due("2026-12-14/ASR")
    check("Asr can be answered with when", hold("Have you prayed Asr", "On time"))
    check("the second question comes by itself, and is answered", hold("Where did you pray", "Masjid", 60)); shot("after-place")
    check("what could come next is said", banner("Next, if you like", 40) != nil); shot("next")
    say("taken after: " + ask("left")); say("sent: " + ask("sent"))
    once("Asr", "ASR", "2026-12-14", "data=rich")
    let all = ask("now"); check("with its place, once", all.components(separatedBy: "PUT /tracking/prayers/daily").count == 2 && all.contains("prayerLocationId"), String(all.suffix(500))); ask("forget")
    open("data=rich&go=%2Fsettings%2Freminders")
    let one = app.descendants(matching: .any).matching(NSPredicate(format: "label BEGINSWITH 'One or two'")).firstMatch; _ = one.waitForExistence(timeout: 120)
    for _ in 0..<3 where !one.isHittable { app.swipeUp() }
    one.tap(); Thread.sleep(forTimeInterval: 3); shot("settings-one")
    due("2026-12-15/whole"); check("the whole day in one question", hold("Did you pray", "One by one"))
    for prayer in ["Fajr", "Dhuhr"] { check("then \(prayer)", hold("Did you pray \(prayer) today", "On time", 25)) }
    check("and the next one waits", banner("Did you pray Asr today", 25) != nil); shot("one-by-one")
    ask("forget"); open("data=rich"); Thread.sleep(forTimeInterval: 8); say("sent after opening: " + ask("now"))
  }

  func testReminders() {
    open("data=typical&account=new&go=%2Fonboarding%2Freminders"); shot("onboarding")
    open("data=rich"); shot("today-offer")
    app.buttons["Turn on reminders"].firstMatch.tap(); Thread.sleep(forTimeInterval: 2); shot("iphone-asks")
    let allow = phone.buttons["Allow"].firstMatch
    check("iPhone asks its own question", allow.waitForExistence(timeout: 5)); if allow.exists { allow.tap() }
    Thread.sleep(forTimeInterval: 4); shot("today-after")
    say("plan: " + ask("plan"))

    due("2026-12-14/ASR")
    check("the app is closed", app.state == .notRunning, "\(app.state.rawValue)")
    let asr = banner("Have you prayed Asr", 320)
    check("Asr came by itself, app closed", asr != nil); shot("asr-banner")
    asr?.press(forDuration: 1.3); Thread.sleep(forTimeInterval: 1.5); shot("asr-buttons")
    check("Prayed can be pressed", press("Prayed")); say("taken after: " + ask("left") + ", app state \(app.state.rawValue)"); Thread.sleep(forTimeInterval: 6)
    let sent = ask("sent"); say("sent: " + sent)
    check("the server got it once, without the app on screen", sent.components(separatedBy: "POST /tracking/prayers/daily").count == 2 && sent.contains("ASR") && app.state != .runningForeground, "app state \(app.state.rawValue)")
    check("the phone let go of the answer", ask("taps") == "0")
    let files = ask("locked"); check("what is kept is locked", files.hasPrefix("locked: plan.locked") && files.contains("state.locked"), files)

    once("Asr", "ASR", "2026-12-14", "data=rich")

    ask("forget"); due("2026-12-14/MAGHRIB")
    let maghrib = banner("Have you prayed Maghrib", 320); check("Maghrib came", maghrib != nil)
    maghrib?.press(forDuration: 1.3); check("Not yet can be pressed", press("Not yet")); Thread.sleep(forTimeInterval: 5)
    let nudge = ask("nudge"); check("Not yet makes one nudge, and logs nothing", nudge.hasPrefix("2026-12-14T") && ask("sent").isEmpty, nudge)
    due("nudge")
    let still = banner("still time for Maghrib", 320); check("the nudge came", still != nil); shot("maghrib-nudge")
    still?.press(forDuration: 1.3); check("and can be answered", press("Prayed")); say("taken after: " + ask("left") + ", app state \(app.state.rawValue)"); Thread.sleep(forTimeInterval: 6)
    let second = ask("sent"); say("sent: " + second); check("Maghrib reached the server", second.contains("MAGHRIB"))
    once("Maghrib, from the nudge", "MAGHRIB", "2026-12-14", "data=rich"); ask("forget")

    due("2026-12-14/ISHA"); _ = banner("Have you prayed Isha", 320)
    due("2026-12-14/evening"); let night = banner("Your evening", 320); check("the evening asks", night != nil); shot("evening-banner"); Thread.sleep(forTimeInterval: 8)
    let top = phone.coordinate(withNormalizedOffset: CGVector(dx: 0.2, dy: 0.0)); top.press(forDuration: 0.1, thenDragTo: phone.coordinate(withNormalizedOffset: CGVector(dx: 0.2, dy: 0.8)))
    Thread.sleep(forTimeInterval: 2); shot("notification-centre")
    XCUIDevice.shared.press(.home); Thread.sleep(forTimeInterval: 1)

    open("data=rich&go=%2Fsettings%2Freminders"); shot("settings")
    for i in 2...4 { app.swipeUp(); Thread.sleep(forTimeInterval: 1.5); shot("settings-\(i)") }
    open("data=rich&go=%2Fway-back"); shot("way-back")
  }

  /// The same with what the app really keeps: the locked entries, its own key, and a server out of reach (src/lab/kept.ts).
  func testZKept() {
    ask("forget"); open("data=lock67"); let shut = ask("sent"); let want = "lock67 a - b abc - - abcd - -"
    check("a Keychain that fails for a moment loses no answer, and none comes back once it was taken", shut.contains(want), String(shut.prefix(200)))
    ask("forget"); open("data=kept"); Thread.sleep(forTimeInterval: 25)
    let begun = ask("sent"); check("signed in, a key made, entries locked and sent", begun.contains("\nREADY") || begun.hasPrefix("READY"), String(begun.prefix(1500)))
    open("data=kept"); shot("kept-today")
    open("data=kept&go=%2Fsettings%2Freminders"); Thread.sleep(forTimeInterval: 3); shot("kept-settings")
    let on = app.switches["Reminders"].firstMatch
    if on.waitForExistence(timeout: 5) { if (on.value as? String) != "1" { on.tap() } } else { say("no switch: " + app.switches.debugDescription.prefix(600)) }
    let allow = phone.buttons["Allow"].firstMatch; if allow.waitForExistence(timeout: 3) { allow.tap() }
    Thread.sleep(forTimeInterval: 5); shot("kept-planned"); say("plan: " + ask("plan"))
    due("2026-12-15/ASR")
    check("the app is closed", app.state == .notRunning, "\(app.state.rawValue)")
    let asr = banner("Have you prayed Asr", 320); check("Asr came by itself from the locked entries, app closed", asr != nil); shot("kept-asr")
    asr?.press(forDuration: 1.3); check("Prayed can be pressed", press("Prayed")); Thread.sleep(forTimeInterval: 35)
    let sent = ask("sent"); say("sent: " + sent)
    check("it is kept in the locked ledger, app closed and no internet", sent.contains("kept POST /tracking/prayers/daily 201") && sent.contains("ASR") && app.state != .runningForeground, "app state \(app.state.rawValue)")
    let files = ask("readable"); check("nothing readable in the app's files", files.hasPrefix("locked"), files)
    once("Asr, locked entries", "ASR", "2026-12-15", "data=kept"); today("Asr"); shot("kept-opened"); ask("forget")

    due("2026-12-15/MAGHRIB")
    let maghrib = banner("Have you prayed Maghrib", 320); check("Maghrib came", maghrib != nil)
    maghrib?.press(forDuration: 1.3); check("Prayed can be pressed", press("Prayed")); Thread.sleep(forTimeInterval: 45)
    once("Maghrib, locked entries", "MAGHRIB", "2026-12-15", "data=kept"); today("Maghrib"); ask("forget")

    // The person opens the app at the very moment the answer is being taken
    due("2026-12-15/ISHA")
    let isha = banner("Have you prayed Isha", 320); check("Isha came", isha != nil)
    isha?.press(forDuration: 1.3); check("Prayed can be pressed", press("Prayed")); app.activate()
    once("Isha, opened at once", "ISHA", "2026-12-15", "data=kept", opens: false); today("Isha"); today("Maghrib"); today("Asr"); shot("kept-all")
    let after = ask("readable"); check("nothing readable in the app's files at the end", after.hasPrefix("locked"), after)
  }
}
