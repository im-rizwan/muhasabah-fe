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
    app.launch(); _ = app.buttons["Go on"].waitForExistence(timeout: 40); see("first")
    guard press("Go on", in: app) else { return }
    sleep(4); see("apple-asks", phone)
    if !press("Continue", in: phone) { press("Continue", in: app) }
    sleep(3); see("apple-asks-again", phone)
    press("Allow with Face ID", in: phone)
    sleep(10); see("after-yes"); see("after-yes-phone", phone)
    guard press("Choose apps", in: app, wait: 20) else { return }
    sleep(8); see("apples-list")
    // The circle at the left of the first groups
    let rows = app.cells.allElementsBoundByIndex.filter { $0.isHittable }
    say("rows \(rows.count) \(rows.prefix(6).map { $0.label })")
    for row in rows.dropFirst().prefix(3) { row.coordinate(withNormalizedOffset: CGVector(dx: 0.06, dy: 0.5)).tap(); sleep(1) }
    sleep(2); see("apples-list-chosen")
    press("Done", in: app); sleep(6); see("chosen"); app.swipeUp(); sleep(2); see("chosen-below")
    XCUIDevice.shared.press(.home); sleep(2)
    for id in ["com.apple.mobilesafari", "com.apple.MobileAddressBook", "com.apple.Maps", "com.apple.mobileslideshow"] {
      let other = XCUIApplication(bundleIdentifier: id)
      other.launch(); sleep(5); see("open-\(id.split(separator: ".").last!)", other); see("open-phone", phone)
    }
  }
}
