import XCTest

/// Does what lab/run.py writes into /tmp/lab/ask, as a person would, and says how it went.
final class UITests: XCTestCase {
  let app = XCUIApplication(bundleIdentifier: "com.muhasabah.app")
  let phone = XCUIApplication(bundleIdentifier: "com.apple.springboard")
  func matching(_ words: String) -> XCUIElementQuery { app.descendants(matching: .any).matching(NSPredicate(format: "label == %@", words)) }
  func testAsked() {
    continueAfterFailure = true
    app.launch(); Thread.sleep(forTimeInterval: 6)
    try? "yes".write(toFile: "/tmp/lab/ready", atomically: true, encoding: .utf8)
    let end = Date().addingTimeInterval(20 * 60)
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
      case "up": app.swipeUp(velocity: .fast); app.swipeUp(velocity: .fast)
      case "type": if app.keyboards.count > 0 { app.typeText(rest) } else { answer = "no" }
      case "slow": for c in rest { app.typeText(String(c)); Thread.sleep(forTimeInterval: 0.25) }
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
