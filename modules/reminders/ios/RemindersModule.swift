import ExpoModulesCore
import UIKit
import UserNotifications

/** What the app can ask of the reminders (modules/reminders/index.ts). */
public class RemindersModule: Module {
  public func definition() -> ModuleDefinition {
    Name("MuhasabahReminders")

    Events("onAnswer")

    OnCreate {
      RemindersCenter.shared.onAnswer = { [weak self] in self?.sendEvent("onAnswer", [:]) }
    }
    OnDestroy {
      RemindersCenter.shared.onAnswer = nil
    }

    AsyncFunction("setPlan") { (plan: String, settled: [String]) in
      guard let data = plan.data(using: .utf8), let json = (try? JSONSerialization.jsonObject(with: data)) as? JSON else {
        throw Exception(name: "ERR_REMINDERS_PLAN", description: "The plan isn't readable")
      }
      Reminders.setPlan(json, settled: settled)
    }
    AsyncFunction("engaged") { Reminders.engaged() }
    AsyncFunction("takeTaps") { () -> String in
      let data = (try? JSONSerialization.data(withJSONObject: Reminders.taps())) ?? Data("[]".utf8)
      return String(decoding: data, as: UTF8.self)
    }
    AsyncFunction("ackTaps") { (ids: [String]) in Reminders.ack(Set(ids)) }
    AsyncFunction("clear") { Reminders.clear() }

    AsyncFunction("status") { () async -> [String: Any?] in
      let settings = await UNUserNotificationCenter.current().notificationSettings()
      let allowed = [.authorized, .provisional, .ephemeral].contains(settings.authorizationStatus)
      return ["allowed": allowed, "asked": settings.authorizationStatus != .notDetermined, "late": 0, "next": Reminders.next()]
    }
    AsyncFunction("requestPermission") { () async throws -> Bool in
      try await UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound])
    }
    AsyncFunction("openNotificationSettings") {
      let address: String
      if #available(iOS 16.0, *) { address = UIApplication.openNotificationSettingsURLString } else { address = UIApplication.openSettingsURLString }
      if let url = URL(string: address) { UIApplication.shared.open(url) }
    }.runOnQueue(.main)

    Function("finished") {
      DispatchQueue.main.async { RemindersCenter.shared.rest() }
    }
  }
}
