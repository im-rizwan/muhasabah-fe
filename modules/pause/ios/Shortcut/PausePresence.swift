import ExpoModulesCore
import UIKit

/**
 Whether someone is in Muhasabah itself. iOS starts this app in the background each time the other app
 opens, and brings it to the front for the pause. Anything it sent then would show the server when someone
 opens that app. So while the pause is on, nothing may be sent before they are really here (src/api/quiet.ts).
 */
final class PausePresence {
  static let shared = PausePresence()
  /** What they just did here may still go out once they leave. */
  private static let after: TimeInterval = 30

  private let lock = NSLock()
  private var here = false
  private var last = Date.distantPast
  private var pausing = false
  private var tell: (() -> Void)?

  var onSeen: (() -> Void)? {
    get { lock.withLock { tell } }
    set { lock.withLock { tell = newValue } }
  }

  var isQuiet: Bool {
    guard ShortcutShelf.shared.plan?.on == true else { return false }
    return lock.withLock { pausing || !here && Date().timeIntervalSince(last) > Self.after }
  }

  func start() {
    let center = NotificationCenter.default
    center.addObserver(forName: UIApplication.didBecomeActiveNotification, object: nil, queue: .main) { _ in self.came() }
    center.addObserver(forName: UIApplication.willResignActiveNotification, object: nil, queue: .main) { _ in self.left() }
  }

  private func came() {
    let seen: (() -> Void)? = lock.withLock {
      guard !pausing else { return nil }
      here = true
      return tell
    }
    seen?()
  }

  private func left() {
    lock.withLock {
      if here { last = Date() }
      here = false
    }
  }

  /** Before the pause comes to the front. */
  func pauseBegins() {
    lock.withLock {
      pausing = true
      here = false
      last = .distantPast
    }
  }

  /** `stays`: they left the other app, and are in Muhasabah now. */
  func pauseEnds(stays: Bool) {
    lock.withLock { pausing = false }
    if stays { came() }
  }
}

public class PauseAppDelegateSubscriber: ExpoAppDelegateSubscriber {
  public func application(_ application: UIApplication, didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]? = nil) -> Bool {
    PausePresence.shared.start()
    let lab = ProcessInfo.processInfo.environment["LAB_PAUSE"] ?? ""
    if let file = ProcessInfo.processInfo.environment["LAB_PLAN"], let data = FileManager.default.contents(atPath: file) {
      do { ShortcutShelf.shared.setPlan(try JSONDecoder().decode(ShortcutPlan.self, from: data)) } catch { print("LAB plan \(error)") }
      let comes = PauseByShortcut.comes(before: "instagram")
      print("LAB comes \(comes), quiet \(PausePresence.shared.isQuiet)")
      DispatchQueue.main.asyncAfter(deadline: .now() + 1) { PauseByShortcut.show(before: "instagram"); print("LAB shown, quiet \(PausePresence.shared.isQuiet)") }
      if lab == "stay" { DispatchQueue.main.asyncAfter(deadline: .now() + 20) { PauseByShortcut.labStay(); print("LAB stays, quiet \(PausePresence.shared.isQuiet) at \(Date())") } }
    }
    return true
  }
}
