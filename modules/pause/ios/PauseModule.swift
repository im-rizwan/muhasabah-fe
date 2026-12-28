import ExpoModulesCore
import SwiftUI
import UIKit
#if PAUSE_SCREEN_TIME
import FamilyControls
#endif

/**
 What the app can ask of the pause on an iPhone (modules/pause/iphone.ts). There are two ways:
 through Shortcuts, which needs nobody's permission, and with Apple's Screen Time, which is only
 in a build made with `screenTime` on (plugins/with-pause-iphone.js).
 */
public class PauseModule: Module {
  #if PAUSE_SCREEN_TIME
  private static let screenTime = true
  #else
  private static let screenTime = false
  #endif

  public func definition() -> ModuleDefinition {
    Name("MuhasabahPauseApple")

    Constant("screenTime") { Self.screenTime }
    Constant("shortcut") { PauseByShortcut.canRun }
    Constant("lab") { ProcessInfo.processInfo.environment["LAB_PAUSE"] ?? "" }

    Events("onSeen")
    OnCreate { PausePresence.shared.onSeen = { [weak self] in self?.sendEvent("onSeen", [:]) } }
    OnDestroy { PausePresence.shared.onSeen = nil }

    // Asked before anything is sent (src/api/quiet.ts)
    Function("isQuiet") { () -> Bool in PausePresence.shared.isQuiet }

    AsyncFunction("setShortcut") { (plan: String) in
      guard let data = plan.data(using: .utf8), let plan = try? JSONDecoder().decode(ShortcutPlan.self, from: data) else { throw unreadable() }
      ShortcutShelf.shared.setPlan(plan)
    }
    AsyncFunction("shortcutStatus") { () -> [String: Any] in
      let state = ShortcutShelf.shared.state
      return ["ran": state.ran, "turnedBack": json(state.back), "prayed": state.prayed, "restUntil": (state.restUntil?.timeIntervalSince1970 ?? 0) * 1000]
    }
    AsyncFunction("rest") { (until: Double) in ShortcutShelf.shared.change { $0.restUntil = until > 0 ? Date(timeIntervalSince1970: until / 1000) : nil } }
    AsyncFunction("preview") { (app: String) in MainActor.assumeIsolated { PauseByShortcut.preview(app) } }.runOnQueue(.main)

    AsyncFunction("clear") {
      ShortcutShelf.shared.clear()
      #if PAUSE_SCREEN_TIME
      PauseShelf.alone { PauseShelf.clear() }
      PauseShields.settle()
      #endif
    }

    #if PAUSE_SCREEN_TIME
    AsyncFunction("setPlan") { (plan: String) in
      guard let data = plan.data(using: .utf8), let plan = try? JSONDecoder().decode(PausePlan.self, from: data) else { throw unreadable() }
      PauseShelf.alone { PauseShelf.write(plan, .plan) }
      guard AuthorizationCenter.shared.authorizationStatus == .approved else { return }
      PauseShields.settle()
    }
    AsyncFunction("status") { () -> [String: Any] in
      let chosen = PauseShields.chosen
      let state = PauseShields.rules()?.state ?? PauseState()
      return [
        "allowed": AuthorizationCenter.shared.authorizationStatus == .approved,
        "chosen": chosen.applicationTokens.count + chosen.categoryTokens.count + chosen.webDomainTokens.count,
        "turnedBack": json(state.back),
        "prayed": state.prayed,
      ]
    }
    // Apple's own question. False when they say no, or this iPhone can't
    AsyncFunction("ask") { () async -> Bool in
      (try? await AuthorizationCenter.shared.requestAuthorization(for: .individual)) != nil
    }
    // Apple's list of apps to choose from. We get back only how many
    AsyncFunction("choose") { (title: String, promise: Promise) in
      guard let top = self.appContext?.utilities?.currentViewController() else { return promise.resolve(nil) }
      let list = UIHostingController(rootView: ChooseApps(title: title, chosen: PauseShields.chosen) { picked in
        top.dismiss(animated: true)
        guard let picked else { return promise.resolve(nil) }
        PauseShelf.alone { PauseShelf.write(picked, .chosen) }
        PauseShields.settle()
        promise.resolve(picked.applicationTokens.count + picked.categoryTokens.count + picked.webDomainTokens.count)
      })
      list.isModalInPresentation = true
      top.present(list, animated: true)
    }.runOnQueue(.main)

    View(UsualDayReport.self) {}
    #endif
  }
}

private func unreadable() -> Exception { Exception(name: "ERR_PAUSE_PLAN", description: "The plan isn't readable") }
private func json(_ days: [String: Int]) -> String { (try? JSONSerialization.data(withJSONObject: days)).map { String(decoding: $0, as: UTF8.self) } ?? "{}" }
