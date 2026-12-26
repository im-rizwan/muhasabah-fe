import ExpoModulesCore
import UIKit

/** Which of the icon's shortcuts was pressed. One pressed while the app was closed waits here until the app asks. */
final class PressedShortcut {
  static let shared = PressedShortcut()
  private var waiting: String?
  var onPress: (() -> Void)?

  /** On the main thread, as UIKit calls. */
  func press(_ id: String) {
    waiting = id
    onPress?()
  }
  func take() -> String? {
    defer { waiting = nil }
    return waiting
  }
}

/** Both a start from the icon and a return to the open app come through here. */
public class ShortcutsAppDelegateSubscriber: ExpoAppDelegateSubscriber {
  public func application(_ application: UIApplication, performActionFor shortcutItem: UIApplicationShortcutItem, completionHandler: @escaping (Bool) -> Void) {
    PressedShortcut.shared.press(shortcutItem.type)
    completionHandler(true)
  }
}

/** What the app can ask (modules/shortcuts/index.ts). */
public class ShortcutsModule: Module {
  public func definition() -> ModuleDefinition {
    Name("MuhasabahShortcuts")

    Events("onPress")

    OnCreate {
      DispatchQueue.main.async { [weak self] in
        PressedShortcut.shared.onPress = { self?.sendEvent("onPress", [:]) }
      }
    }
    OnDestroy {
      DispatchQueue.main.async { PressedShortcut.shared.onPress = nil }
    }

    AsyncFunction("take") { () -> String? in PressedShortcut.shared.take() }.runOnQueue(.main)
  }
}
