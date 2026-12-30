import SwiftUI
import UIKit

/** What our action in Shortcuts asks for (App/PauseIntent.swift, part of the app itself). */
public enum PauseByShortcut {
  /** From iOS 26 on an action can look first, and come to the front only when there is a pause. Before, it would come in a circle. */
  static var canRun: Bool { if #available(iOS 26.0, *) { return true } else { return false } }

  /** The apps in the action's own list, with the address that opens each. They aren't Apple's to promise: where one doesn't open, the page says so. */
  static let addresses: [String: (name: String, url: String)] = [
    "instagram": ("Instagram", "instagram://app"),
    "facebook": ("Facebook", "fb://"),
    "x": ("X", "twitter://"),
    "tiktok": ("TikTok", "tiktok://"),
    "youtube": ("YouTube", "youtube://"),
    "snapchat": ("Snapchat", "snapchat://"),
    "reddit": ("Reddit", "reddit://"),
    "threads": ("Threads", "barcelona://"),
    "pinterest": ("Pinterest", "pinterest://"),
    "netflix": ("Netflix", "nflx://"),
  ]

  static func rules() -> ShortcutRules? { ShortcutShelf.shared.plan.map { ShortcutRules(plan: $0, state: ShortcutShelf.shared.state, now: Date()) } }

  /** An app was opened. True: a pause comes, and `show` or `givenUp` has to follow. */
  public static func comes(before app: String) -> Bool {
    PausePresence.shared.otherOpened()
    guard var rules = rules() else { return false }
    let comes = rules.comes(before: app)
    ShortcutShelf.shared.change { $0 = rules.state }
    if comes { PausePresence.shared.pauseBegins() }
    return comes
  }

  /** iOS didn't let us come to the front. Then the other app just stays open. */
  public static func givenUp() { PausePresence.shared.pauseEnds(stays: false) }

  @MainActor public static func show(before app: String) { PauseWindow.show(app, example: nil) }
  @MainActor static func preview(_ app: String, atPrayer: Bool) { PauseWindow.show(app, example: atPrayer ? .prayer : .question) }
}

/** The pause stands in a window of its own over the app, and is there before the app's pages are. */
@MainActor
private enum PauseWindow {
  static var window: UIWindow?
  static var leaving: NSObjectProtocol?

  static func show(_ app: String, example: PauseView.Example?) {
    let isPreview = example != nil
    let scenes = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }
    guard let rules = PauseByShortcut.rules(), let scene = scenes.first(where: { $0.activationState == .foregroundActive }) ?? scenes.first else {
      if !isPreview { PauseByShortcut.givenUp() }
      return
    }
    let new = UIWindow(windowScene: scene)
    new.windowLevel = .alert + 1
    new.rootViewController = UIHostingController(rootView: PauseView(app: app, rules: rules, example: example) { end(stays: true, isPreview: isPreview) })
    new.makeKeyAndVisible()
    window = new
    // The other app, the home screen or a locked screen is in front: the next opening gets a page of its own
    if let leaving { NotificationCenter.default.removeObserver(leaving) }
    leaving = NotificationCenter.default.addObserver(forName: UIApplication.didEnterBackgroundNotification, object: nil, queue: .main) { _ in
      MainActor.assumeIsolated { end(stays: false, isPreview: isPreview) }
    }
  }

  private static func end(stays: Bool, isPreview: Bool) {
    guard window != nil else { return }
    window?.isHidden = true
    window = nil
    if let leaving { NotificationCenter.default.removeObserver(leaving) }
    leaving = nil
    if !isPreview { PausePresence.shared.pauseEnds(stays: stays) }
  }
}
