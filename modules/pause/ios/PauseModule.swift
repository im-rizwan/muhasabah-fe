import ExpoModulesCore
import SwiftUI
import UIKit
#if PAUSE_SCREEN_TIME
import FamilyControls
#endif

/**
 What the app can ask of the pause on an iPhone (modules/pause/iphone.ts). It works with Apple's Screen
 Time, which is only in a build made with `screenTime` on (plugins/with-pause-iphone.js). The older way,
 through Shortcuts, only goes on for those who set it up before.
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
    Constant("lab") { ProcessInfo.processInfo.environment["LAB_PAUSE"] ?? "" }
    Constant("shortcut") { PauseByShortcut.canRun }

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
      return ["ran": state.ran, "turnedBack": json(state.back), "prayed": state.prayed]
    }
    AsyncFunction("preview") { (app: String, atPrayer: Bool) in MainActor.assumeIsolated { PauseByShortcut.preview(app, atPrayer: atPrayer) } }.runOnQueue(.main)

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
      guard isAllowed() else { return PauseShelf.alone { _ = PauseShelf.write(plan, .plan) } }
      PauseShields.adopt(plan)
    }
    AsyncFunction("status") { () -> [String: Any] in
      let state = PauseShields.rules()?.state ?? PauseState()
      if ProcessInfo.processInfo.environment["LAB_PAUSE"] == "page:ready" {
        let wrote = PauseShelf.write(["a": 1], .watched)
        NSLog("%@", "LAB shelf wrote \(wrote) read \(PauseShelf.read([String: Int].self, .watched) ?? [:]) plan \(PauseShelf.read(PausePlan.self, .plan)?.apps.count ?? -1)")
        let file = FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: PauseShelf.group)?.appendingPathComponent("pause/plan")
        NSLog("%@", "LAB open words in the file: \(file.flatMap { try? Data(contentsOf: $0) }.map { String(decoding: $0, as: UTF8.self).contains("Do you want") } ?? false)")
      }
      let lab = ProcessInfo.processInfo.environment["LAB_PAUSE"] ?? ""
      if ["page:none", "page:ready", "page:sheet", "page:list", "page:verse"].contains(lab) {
        let sealed = { (n: UInt8) in Data("{\"data\":\"\(Data(repeating: n, count: 128).base64EncodedString())\"}".utf8).base64EncodedString() }
        return ["allowed": true, "chosen": lab == "page:none" ? [] : [["kind": "app", "id": sealed(1)], ["kind": "app", "id": sealed(2)], ["kind": "group", "id": sealed(3)]], "turnedBack": "{}", "prayed": [String]()]
      }
      return ["allowed": isAllowed(), "chosen": PauseShields.items(), "turnedBack": json(state.back), "prayed": state.prayed]
    }
    // "Change or turn off this limit", on Apple's page: Muhasabah was opened for it. Said until `wanted` is asked
    AsyncFunction("opened") { () -> Bool in PauseShields.rules()?.wanted != nil }
    AsyncFunction("wanted") { () -> String? in
      PauseShields.settle { rules -> String? in
        defer { rules.state.wanted = nil }
        return rules.wanted
      } ?? nil
    }
    // Apple's own question. What came of it, in a word of ours (Asked in modules/pause/iphone.ts)
    AsyncFunction("ask") { () async -> String in
      do {
        try await AuthorizationCenter.shared.requestAuthorization(for: .individual)
        return "yes"
      } catch let error as FamilyControlsError {
        switch error {
        case .authenticationMethodUnavailable: return "passcode"
        case .networkError: return "network"
        case .restricted, .authorizationConflict, .invalidAccountType: return "managed"
        case .authorizationCanceled: return "no"
        default: return "failed"
        }
      } catch {
        return "failed"
      }
    }
    // Apple's list to choose from. We get back a sealed name for each, or null when they left it
    AsyncFunction("choose") { (title: String, promise: Promise) in
      guard let top = self.appContext?.utilities?.currentViewController() else { return promise.resolve(nil) }
      let list = UIHostingController(rootView: ChooseApps(title: title, chosen: PauseShields.chosen) { picked in
        top.dismiss(animated: true)
        guard let picked else { return promise.resolve(nil) }
        guard picked.applicationTokens.count + picked.categoryTokens.count + picked.webDomainTokens.count <= PauseShields.most else { return promise.resolve(["tooMany": true, "chosen": PauseShields.items()]) }
        PauseShelf.alone { _ = PauseShelf.write(picked, .chosen) }
        PauseShields.settle()
        promise.resolve(["tooMany": false, "chosen": PauseShields.items()])
      })
      list.isModalInPresentation = true
      top.present(list, animated: true)
    }.runOnQueue(.main)

    View(PhoneUseReport.self) {
      ViewName("PhoneUseReport")
      Prop("day") { (view: PhoneUseReport, day: Int) in view.day = day }
    }
    View(ChosenLabel.self) {
      ViewName("ChosenLabel")
      Prop("item") { (view: ChosenLabel, item: String) in view.item = item }
    }
    #endif
  }
}

#if PAUSE_SCREEN_TIME
private func isAllowed() -> Bool {
  let status = AuthorizationCenter.shared.authorizationStatus
  // Only given in the EU, to apps that ask to read what someone uses. Ours doesn't, but it is a yes all the same
  if #available(iOS 26.4, *), status == .approvedWithDataAccess { return true }
  return status == .approved
}
#endif

private func unreadable() -> Exception { Exception(name: "ERR_PAUSE_PLAN", description: "The plan isn't readable") }
private func json(_ days: [String: Int]) -> String { (try? JSONSerialization.data(withJSONObject: days)).map { String(decoding: $0, as: UTF8.self) } ?? "{}" }
