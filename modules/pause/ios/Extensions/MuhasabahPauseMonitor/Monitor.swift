import DeviceActivity
import Foundation
import UserNotifications

/** Apple calls it when a day begins, when an app's limit is reached, and when a time that someone chose is over. Whatever the call, the phone is made to match the rules. */
final class Monitor: DeviceActivityMonitor {
  override func intervalDidStart(for activity: DeviceActivityName) {
    super.intervalDidStart(for: activity)
    PauseShields.settle()
  }

  override func intervalDidEnd(for activity: DeviceActivityName) {
    super.intervalDidEnd(for: activity)
    PauseShields.settle()
  }

  override func eventDidReachThreshold(_ event: DeviceActivityEvent.Name, activity: DeviceActivityName) {
    super.eventDidReachThreshold(event, activity: activity)
    guard let key = PauseShields.watched(event) else { return }
    PauseShields.settle { $0.reached(key) }
  }

  /** Only comes to someone who allowed notifications, and names no app: Apple doesn't tell us which it is. */
  override func eventWillReachThresholdWarning(_ event: DeviceActivityEvent.Name, activity: DeviceActivityName) {
    super.eventWillReachThresholdWarning(event, activity: activity)
    guard let rules = PauseShields.rules(), let key = PauseShields.watched(event), let limit = rules.plan.limits[key], limit.minutes > PauseShields.warnMinutes, !rules.isOver(key) else { return }
    let said = UNMutableNotificationContent()
    said.title = rules.plan.words.soon
    UNUserNotificationCenter.current().add(UNNotificationRequest(identifier: "pause.soon", content: said, trigger: nil))
  }
}
