import ExpoModulesCore
import UIKit

/**
 Whether someone is in Muhasabah itself. iOS starts this app in the background each time the other app
 opens, and brings it to the front for the pause. Anything it sent then would show the server when someone
 opens that app. So nothing may be sent before they are really here, whatever the pause says (src/api/quiet.ts).
 */
final class PausePresence {
  static let shared = PausePresence()

  private let lock = NSLock()
  private var presence = Presence()
  private var tell: (() -> Void)?

  var onSeen: (() -> Void)? {
    get { lock.withLock { tell } }
    set { lock.withLock { tell = newValue } }
  }

  var isQuiet: Bool { lock.withLock { presence.isQuiet(Date()) } }

  func start() {
    let center = NotificationCenter.default
    center.addObserver(forName: UIApplication.didBecomeActiveNotification, object: nil, queue: .main) { _ in self.came() }
    center.addObserver(forName: UIApplication.willResignActiveNotification, object: nil, queue: .main) { _ in self.lock.withLock { self.presence.left(Date()) } }
  }

  private func came() {
    let seen: (() -> Void)? = lock.withLock { presence.came() ? tell : nil }
    seen?()
  }

  func otherOpened() { lock.withLock { presence.otherOpened() } }
  func pauseBegins() { lock.withLock { presence.pauseBegins() } }

  /** `stays`: they left the other app, and are in Muhasabah now. */
  func pauseEnds(stays: Bool) {
    lock.withLock { presence.pauseEnds() }
    if stays { came() }
  }
}

public class PauseAppDelegateSubscriber: ExpoAppDelegateSubscriber {
  public func application(_ application: UIApplication, didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]? = nil) -> Bool {
    let env = ProcessInfo.processInfo.environment
    if let file = env["LAB_PLAN"], let data = FileManager.default.contents(atPath: file), let plan = try? JSONDecoder().decode(ShortcutPlan.self, from: data) { ShortcutShelf.shared.setPlan(plan) }
    NSLog("LAB start, plan on: %@, quiet: %@", String(describing: ShortcutShelf.shared.plan?.on), String(PausePresence.shared.isQuiet))
    if env["LAB_LATE"] == "1" {
      // As if iOS had started it in the background: nobody comes for 15 seconds
      DispatchQueue.main.asyncAfter(deadline: .now() + 15) { NSLog("LAB comes"); PausePresence.shared.start(); NotificationCenter.default.post(name: UIApplication.didBecomeActiveNotification, object: nil) }
    } else { PausePresence.shared.start() }
    if env["LAB_PAUSE"] == "stay" {
      PausePresence.shared.otherOpened(); PausePresence.shared.pauseBegins()
      DispatchQueue.main.asyncAfter(deadline: .now() + 1) { PauseByShortcut.show(before: "instagram") }
      DispatchQueue.main.asyncAfter(deadline: .now() + 15) { NSLog("LAB stays"); PausePresence.shared.pauseEnds(stays: true) }
    }
    return true
  }
}
