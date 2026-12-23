import ExpoModulesCore
import UIKit
import UserNotifications

/** Hears what is pressed. Set at launch, before iOS hands over the answer that started the app. */
final class RemindersCenter: NSObject, UNUserNotificationCenterDelegate {
  static let shared = RemindersCenter()

  /** Told after each answer is on disk, once the app's own code runs. */
  var onAnswer: (() -> Void)?

  private var task: UIBackgroundTaskIdentifier = .invalid
  /** Long enough to send an answer, well inside what iOS allows. */
  private let sendingTime: TimeInterval = 20

  func userNotificationCenter(_ center: UNUserNotificationCenter, didReceive response: UNNotificationResponse, withCompletionHandler completionHandler: @escaping () -> Void) {
    let info = response.notification.request.content.userInfo
    guard let item = info["item"] as? String else {
      completionHandler()
      return
    }
    switch response.actionIdentifier {
    case UNNotificationDismissActionIdentifier:
      completionHandler()
    case UNNotificationDefaultActionIdentifier, Reminders.open:
      Reminders.opened()
      if let url = (info["url"] as? String).flatMap(URL.init(string:)) {
        // After launch has settled, as if the person had followed a link to the page
        DispatchQueue.main.async { UIApplication.shared.open(url) }
      }
      completionHandler()
    default:
      stayAwake()
      Reminders.answer(item, action: response.actionIdentifier, asShown: info["asShown"] as? String) { [weak self] in
        self?.onAnswer?()
        completionHandler()
      }
    }
  }

  func userNotificationCenter(_ center: UNUserNotificationCenter, willPresent notification: UNNotification, withCompletionHandler completionHandler: @escaping (UNNotificationPresentationOptions) -> Void) {
    let info = notification.request.content.userInfo
    guard info["item"] != nil else {
      completionHandler([.banner, .list, .sound])
      return
    }
    // The app is open: it appears without a sound, and not at all if it was just logged
    completionHandler(Reminders.stillWanted(info["asShown"] as? String) ? [.banner, .list] : [])
  }

  /** Asks iOS for a few seconds more, so the answer can be sent as well as saved. */
  private func stayAwake() {
    guard task == .invalid else { return }
    task = UIApplication.shared.beginBackgroundTask(withName: "Send a reminder's answer") { [weak self] in self?.rest() }
    DispatchQueue.main.asyncAfter(deadline: .now() + sendingTime) { [weak self] in self?.rest() }
  }

  func rest() {
    guard task != .invalid else { return }
    UIApplication.shared.endBackgroundTask(task)
    task = .invalid
  }
}

public class RemindersAppDelegateSubscriber: ExpoAppDelegateSubscriber {
  public func application(_ application: UIApplication, didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]? = nil) -> Bool {
    UNUserNotificationCenter.current().delegate = RemindersCenter.shared
    Reminders.launched()
    return true
  }
}
