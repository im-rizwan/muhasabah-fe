import DeviceActivity
import ExpoModulesCore
import FamilyControls
import SwiftUI
import UIKit

/** What the app can ask of the pause on an iPhone (modules/pause/iphone.ts). */
public class PauseModule: Module {
  public func definition() -> ModuleDefinition {
    Name("MuhasabahPauseApple")

    AsyncFunction("setPlan") { (plan: String) in
      guard let data = plan.data(using: .utf8), let plan = try? JSONDecoder().decode(PausePlan.self, from: data) else {
        throw Exception(name: "ERR_PAUSE_PLAN", description: "The plan isn't readable")
      }
      PauseShelf.alone { PauseShelf.write(plan, .plan) }
      guard AuthorizationCenter.shared.authorizationStatus == .approved else { return }
      PauseShields.settle()
    }
    AsyncFunction("clear") {
      PauseShelf.alone { PauseShelf.clear() }
      PauseShields.settle()
    }
    AsyncFunction("status") { () -> [String: Any] in
      let chosen = PauseShields.chosen
      let state = PauseShields.rules()?.state ?? PauseState()
      let back = (try? JSONSerialization.data(withJSONObject: state.back)).map { String(decoding: $0, as: UTF8.self) } ?? "{}"
      return [
        "allowed": AuthorizationCenter.shared.authorizationStatus == .approved,
        "chosen": chosen.applicationTokens.count + chosen.categoryTokens.count + chosen.webDomainTokens.count,
        "turnedBack": back,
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
  }
}

private struct ChooseApps: View {
  let title: String
  @State var chosen: FamilyActivitySelection
  let done: (FamilyActivitySelection?) -> Void

  var body: some View {
    NavigationStack {
      FamilyActivityPicker(selection: $chosen)
        .navigationTitle(title)
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
          ToolbarItem(placement: .cancellationAction) { Button("Cancel") { done(nil) } }
          ToolbarItem(placement: .confirmationAction) { Button("Done") { done(chosen) } }
        }
    }
  }
}

/** The room on our page where Apple's part draws the phone's use (Extensions/MuhasabahPauseReport). */
final class UsualDayReport: ExpoView {
  private var host: UIViewController?

  required init(appContext: AppContext? = nil) {
    super.init(appContext: appContext)
    let calendar = Calendar.current
    let today = calendar.startOfDay(for: Date())
    let week = DateInterval(start: calendar.date(byAdding: .day, value: -7, to: today)!, end: today)
    let report = UIHostingController(rootView: DeviceActivityReport(DeviceActivityReport.Context("pause.usual"), filter: DeviceActivityFilter(segment: .daily(during: week))))
    report.view.backgroundColor = .clear
    addSubview(report.view)
    host = report
  }

  override func layoutSubviews() {
    super.layoutSubviews()
    host?.view.frame = bounds
  }
}
