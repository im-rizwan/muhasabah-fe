import SwiftUI
import UIKit
final class PausePresence {
  static let shared = PausePresence()
  func pauseBegins() { print("begins") }
  func pauseEnds(stays: Bool) { print("ends, stays \(stays)") }
}
@main final class Lab: UIResponder, UIApplicationDelegate {
  func application(_ a: UIApplication, didFinishLaunchingWithOptions o: [UIApplication.LaunchOptionsKey: Any]? = nil) -> Bool {
    setbuf(stdout, nil)
    let plan = try! JSONDecoder().decode(ShortcutPlan.self, from: FileManager.default.contents(atPath: ProcessInfo.processInfo.environment["PLAN"]!)!)
    ShortcutShelf.shared.setPlan(plan)
    print("comes", PauseByShortcut.comes(before: "instagram"))
    DispatchQueue.main.asyncAfter(deadline: .now() + 0.5) { PauseByShortcut.show(before: "instagram") }
    return true
  }
}
