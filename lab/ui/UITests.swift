import XCTest

/// Does what lab/run.py writes into /tmp/lab/ask, as a person would, and says how it went.
final class UITests: XCTestCase {
  let app = XCUIApplication(bundleIdentifier: "com.muhasabah.app.trial")
  let phone = XCUIApplication(bundleIdentifier: "com.apple.springboard")
  func matching(_ words: String) -> XCUIElementQuery { app.descendants(matching: .any).matching(NSPredicate(format: "label == %@", words)) }
  /// Typing at so many keys a second. XCTest itself knows only its own top speed, 60 a second. "" when it worked.
  func type(_ text: String, speed: UInt) -> String {
    guard let P = NSClassFromString("XCPointerEventPath") as? NSObject.Type, let R = NSClassFromString("XCSynthesizedEventRecord") as? NSObject.Type else { return "no classes" }
    let make = NSSelectorFromString("alloc"), forText = NSSelectorFromString("initForTextInput"), named = NSSelectorFromString("initWithName:")
    let keys = NSSelectorFromString("typeText:atOffset:typingSpeed:shouldRedact:"), add = NSSelectorFromString("addPointerEventPath:"), play = NSSelectorFromString("synthesizeEvent:completion:")
    guard P.instancesRespond(to: forText), P.instancesRespond(to: keys), R.instancesRespond(to: named), R.instancesRespond(to: add) else { return "no methods" }
    guard let path = P.perform(make)?.takeUnretainedValue().perform(forText)?.takeUnretainedValue() as? NSObject else { return "no path" }
    typealias Keys = @convention(c) (AnyObject, Selector, NSString, Double, UInt, Bool) -> Void
    unsafeBitCast(path.method(for: keys), to: Keys.self)(path, keys, text as NSString, 0, speed, false)
    guard let record = R.perform(make)?.takeUnretainedValue().perform(named, with: "typing" as NSString)?.takeUnretainedValue() as? NSObject else { return "no record" }
    _ = record.perform(add, with: path)
    guard let player = XCUIDevice.shared.value(forKey: "eventSynthesizer") as? NSObject, player.responds(to: play) else { return "no player" }
    let done = expectation(description: "typed"); var wrong = ""
    let after: @convention(block) (Bool, NSError?) -> Void = { ok, error in if !ok { wrong = error?.localizedDescription ?? "refused" }; done.fulfill() }
    typealias Play = @convention(c) (AnyObject, Selector, AnyObject, @convention(block) (Bool, NSError?) -> Void) -> Bool
    _ = unsafeBitCast(player.method(for: play), to: Play.self)(player, play, record, after)
    wait(for: [done], timeout: 30)
    return wrong
  }
  func testAsked() {
    continueAfterFailure = true
    app.launch(); Thread.sleep(forTimeInterval: 6)
    try? "yes".write(toFile: "/tmp/lab/ready", atomically: true, encoding: .utf8)
    let end = Date().addingTimeInterval(55 * 60)
    while Date() < end {
      guard let all = try? String(contentsOfFile: "/tmp/lab/ask", encoding: .utf8) else { Thread.sleep(forTimeInterval: 0.1); continue }
      try? FileManager.default.removeItem(atPath: "/tmp/lab/ask")
      let parts = all.split(separator: " ", maxSplits: 1).map(String.init), rest = parts.count > 1 ? parts[1] : ""
      var answer = "yes"
      switch parts[0] {
      case "open": app.open(URL(string: rest)!); Thread.sleep(forTimeInterval: 2)
      case "launch": app.launch(); Thread.sleep(forTimeInterval: 4)
      case "shot": try? XCUIScreen.main.screenshot().pngRepresentation.write(to: URL(fileURLWithPath: rest))
      case "texts": answer = app.descendants(matching: .staticText).allElementsBoundByIndex.prefix(60).map { $0.label }.joined(separator: "\n")
      case "wait":
        let two = rest.split(separator: " ", maxSplits: 1).map(String.init)
        answer = app.descendants(matching: .any).matching(NSPredicate(format: "label CONTAINS %@", two[1])).firstMatch.waitForExistence(timeout: Double(two[0])!) ? "yes" : "no"
      case "tap":
        let button = app.buttons[rest].firstMatch
        if button.waitForExistence(timeout: 8) { button.tap() } else if matching(rest).firstMatch.exists { matching(rest).firstMatch.tap() } else { answer = "no" }
      case "last-button":
        if let button = app.buttons.matching(NSPredicate(format: "label == %@", rest)).allElementsBoundByIndex.last(where: { $0.isHittable }) { button.tap() } else { answer = "no" }
      case "switch", "switched":
        let all = app.switches.matching(NSPredicate(format: "label == %@", rest)), one = all.firstMatch
        if !one.waitForExistence(timeout: 8) { answer = "no" } else if parts[0] == "switched" { answer = "\(one.value ?? "?")" } else { one.tap() }
      case "home": XCUIDevice.shared.press(.home)
      case "back": app.activate()
      case "up": app.swipeUp(velocity: .fast); app.swipeUp(velocity: .fast)
      case "type": if app.keyboards.count > 0 { app.typeText(rest) } else { answer = "no" }
      case "slow": for c in rest { app.typeText(String(c)); Thread.sleep(forTimeInterval: 0.25) }
      case "speed":
        let two = rest.split(separator: " ", maxSplits: 1).map(String.init), began = Date()
        let wrong = type(two[1], speed: UInt(two[0])!)
        answer = wrong.isEmpty ? String(format: "%.1f keys a second", Double(two[1].count) / Date().timeIntervalSince(began)) : "FAILED: " + wrong
      case "single":
        let began = Date()
        for c in rest { app.typeText(String(c)) }
        answer = String(format: "%.1f keys a second", Double(rest.count) / Date().timeIntervalSince(began))
      case "keys": for c in rest { app.keys[String(c)].tap() }
      case "values": answer = (app.textFields.allElementsBoundByIndex + app.secureTextFields.allElementsBoundByIndex).map { "\($0.value ?? "")" }.joined(separator: " | ")
      case "field":
        let field = rest == "Password" ? app.secureTextFields.firstMatch : app.textFields.firstMatch
        if field.waitForExistence(timeout: 8) { field.tap() } else { answer = "no" }
      case "last":
        let all = app.textFields.allElementsBoundByIndex
        if let field = all.last { field.tap() } else { answer = "no" }
      case "ticked":
        let box = matching(rest).firstMatch
        answer = box.exists ? "\(box.value ?? "")|\(box.isSelected)" : "no"
      case "allow":
        let allow = phone.buttons.matching(NSPredicate(format: "label IN {'Allow', 'OK'}")).firstMatch
        if allow.waitForExistence(timeout: 5) { allow.tap() } else { answer = "no" }
      case "end": try? "yes".write(toFile: "/tmp/lab/answer", atomically: true, encoding: .utf8); return
      default: answer = "?"
      }
      try? answer.write(toFile: "/tmp/lab/answer", atomically: true, encoding: .utf8)
    }
  }
}
