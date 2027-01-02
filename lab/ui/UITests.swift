import XCTest

/// Notes on Today, one after another in an app that stays open.
final class UITests: XCTestCase {
  let app = XCUIApplication(bundleIdentifier: "com.muhasabah.app")
  var number = 0
  override func setUp() { continueAfterFailure = true }
  func shot(_ name: String) { number += 1; try? XCUIScreen.main.screenshot().pngRepresentation.write(to: URL(fileURLWithPath: String(format: "/tmp/lab/shots/light-%02d-%@.png", number, name))) }
  func say(_ line: String) { let h = FileHandle(forWritingAtPath: "/tmp/lab/shots/results.txt")!; h.seekToEndOfFile(); h.write((line + "\n").data(using: .utf8)!); h.closeFile() }
  func check(_ what: String, _ ok: Bool, _ extra: String = "") { say((ok ? "PASS " : "FAIL ") + what + (extra.isEmpty ? "" : " (\(extra))")) }
  func testNotes() {
    app.launchArguments = ["-demo", "muhasabah://demo?data=rich&at=15:50&day=2026-12-18&go=%2Ftoday"]; app.launch(); Thread.sleep(forTimeInterval: 14)
    let close = app.buttons.matching(NSPredicate(format: "label BEGINSWITH %@", "Close “")).firstMatch, ways = app.buttons["More ways to use the bar"].firstMatch
    for i in 1...4 {
      guard close.waitForExistence(timeout: 100) else { shot("none-\(i)"); check("note \(i) comes", false, app.staticTexts.allElementsBoundByIndex.prefix(12).map { $0.label }.joined(separator: " | ")); return }
      Thread.sleep(forTimeInterval: 1.5); shot("note-\(i)")
      let title = String(close.label.dropFirst(7).dropLast()), says = app.descendants(matching: .any).matching(NSPredicate(format: "label BEGINSWITH %@", title)).allElementsBoundByIndex.map { $0.frame.maxY }.max() ?? close.frame.maxY
      check("note \(i) has its room", ways.frame.minY >= says - 1, "“\(title)” ends at \(Int(says)), the day begins at \(Int(ways.frame.minY))")
      close.tap(); Thread.sleep(forTimeInterval: 1.2); check("closed", !close.exists)
    }
  }
}
