import XCTest

/// Presses through the page as a person would, as far as a simulator goes. Pictures and what was on the screen land in /tmp/shots.
final class Presses: XCTestCase {
  let app = XCUIApplication(bundleIdentifier: "com.muhasabah.screentime")
  let phone = XCUIApplication(bundleIdentifier: "com.apple.springboard")
  var n = 0

  func see(_ name: String, _ of: XCUIApplication? = nil) {
    n += 1
    let at = "/tmp/shots/\(String(format: "%02d", n))-\(name)"
    try? XCUIScreen.main.screenshot().pngRepresentation.write(to: URL(fileURLWithPath: at + ".png"))
    try? (of ?? app).debugDescription.write(toFile: at + ".txt", atomically: true, encoding: .utf8)
  }
  func say(_ words: String) { NSLog("%@", "LAB \(words)") }
  @discardableResult
  func press(_ name: String, in of: XCUIApplication, wait: Double = 8) -> Bool {
    let button = of.buttons[name].firstMatch
    guard button.waitForExistence(timeout: wait) else { say("no \(name)"); return false }
    button.tap(); say("pressed \(name)")
    return true
  }

  func testThrough() {
    continueAfterFailure = true
    app.launch(); sleep(12); see("first")
    guard press("Go on", in: app) else { return }
    sleep(4); see("apple-asks", phone)
    if !press("Continue", in: phone, wait: 6) { press("Continue", in: app, wait: 3) }
    sleep(12); see("after-continue", phone); see("after-continue-app")
    guard press("Choose apps", in: app, wait: 20) else { return }
    sleep(6); see("apples-list")
    // The first group of apps, its circle at the left
    let row = app.cells.element(boundBy: 1)
    if row.waitForExistence(timeout: 5) { row.coordinate(withNormalizedOffset: CGVector(dx: 0.06, dy: 0.5)).tap() }
    sleep(2); see("apples-list-chosen")
    press("Done", in: app); sleep(6); see("chosen")
    for id in ["com.apple.mobilesafari", "com.apple.MobileAddressBook", "com.apple.Maps"] {
      let other = XCUIApplication(bundleIdentifier: id)
      other.launch(); sleep(5); see("open-\(id.split(separator: ".").last!)", other)
    }
  }
}
