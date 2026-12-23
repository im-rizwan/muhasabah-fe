import Foundation
import UserNotifications

/**
 The reminders themselves. The app writes a plan of the coming weeks (see
 src/features/reminders); this sets as many as iOS holds, takes each answer and
 tops the rest up, with the app closed. It makes no decisions about worship or
 words: those are all in the plan.

 iOS shows a reminder without waking the app, so everything has to be right
 when it is set: each answer, each opening and each new plan sets them again.
 */
enum Reminders {
  static let notYet = "notyet"
  static let open = "open"
  static let undo = "undo"

  /** iOS keeps the next 64 of an app and drops the rest. A few are left for nudges. */
  static let most = 60
  /** A nudge sooner than this would be pestering. */
  private static let nudgeLeast: TimeInterval = 15 * 60
  /** Ours, among whatever else the app may one day show. */
  static let prefix = "reminder:"

  private static let queue = DispatchQueue(label: "com.muhasabah.reminders")
  private static var center: UNUserNotificationCenter { .current() }
  /** Goes up with every change: iOS answers later, and an older answer must not undo a newer change. */
  private static var turn = 0

  // MARK: - From the app

  static func setPlan(_ plan: JSON, settled: [String]) {
    queue.sync {
      ReminderStore.forgetReadable()
      var state = ReminderStore.state
      let waiting = state.taps.filter { settles($0["action"] as? String) }.flatMap { $0["about"] as? [String] ?? [] }
      state.settled = Set(settled).union(waiting)
      ReminderStore.plan = plan
      ReminderStore.state = state
      registerCategories(plan)
      refill()
    }
  }

  static func engaged() {
    queue.sync {
      var state = ReminderStore.state
      state.engagedOn = WallClock.day(Date())
      ReminderStore.state = state
      refill()
    }
  }

  static func taps() -> [JSON] { queue.sync { ReminderStore.state.taps } }

  static func ack(_ ids: Set<String>) {
    queue.sync {
      var state = ReminderStore.state
      state.taps = state.taps.filter { !ids.contains($0["id"] as? String ?? "") }
      ReminderStore.state = state
    }
  }

  static func clear() {
    queue.sync {
      ReminderStore.clear()
      turn += 1
      withOurs { pending, shown in
        center.removePendingNotificationRequests(withIdentifiers: pending)
        center.removeDeliveredNotifications(withIdentifiers: shown.map(\.request.identifier))
      }
    }
  }

  static func next() -> String? {
    queue.sync {
      guard let plan = ReminderStore.plan else { return nil }
      return upcoming(plan, ReminderStore.state, Date()).first?["at"] as? String
    }
  }

  // MARK: - At launch, and from a reminder

  /** The buttons have to be known to iOS from the start of every launch. */
  static func launched() {
    queue.sync {
      if let plan = ReminderStore.plan { registerCategories(plan) }
    }
  }

  /** A button was pressed: on disk first, then the rest are set again. Calls `done` once iOS may forget about it. */
  static func answer(_ itemId: String, action: String, asShown: String?, done finish: @escaping () -> Void) {
    // UIKit takes its answer back on the main thread only
    let done = { DispatchQueue.main.async(execute: finish) }
    queue.async {
      var state = ReminderStore.state
      let now = Date()
      state.engagedOn = WallClock.day(now)
      // The question that was read is the one answered, whatever a later plan has in its place
      let item = asRead(asShown) ?? find(itemId, state)
      let about = item?["about"] as? [String] ?? []
      state.taps.append([
        "id": UUID().uuidString,
        "item": itemId,
        "action": action,
        "at": Int(now.timeIntervalSince1970 * 1000),
        "owner": ReminderStore.plan?["owner"] as? String ?? "",
        "about": about,
        "data": item?["data"] as? JSON ?? [:]
      ])
      if settles(action) { state.settled.formUnion(about) }
      if action == notYet, let item, let nudge = nudge(for: item, now) {
        state.nudges = state.nudges.filter { $0["id"] as? String != nudge["id"] as? String } + [nudge]
      }
      ReminderStore.state = state
      refill(done: done)
    }
  }

  static func opened() {
    engaged()
  }

  /** One that comes while the app is open: not if it was logged a moment ago. */
  static func stillWanted(_ asShown: String?) -> Bool {
    queue.sync { asRead(asShown).map { !isSettled($0, ReminderStore.state) } ?? false }
  }

  private static func asRead(_ raw: String?) -> JSON? {
    raw.flatMap { (try? JSONSerialization.jsonObject(with: Data($0.utf8))) as? JSON }
  }

  // MARK: - The plan

  private static func all(_ plan: JSON, _ state: ReminderState) -> [JSON] { (plan["items"] as? [JSON] ?? []) + state.nudges }

  private static func find(_ id: String, _ state: ReminderState) -> JSON? {
    ReminderStore.plan.flatMap { all($0, state).first { $0["id"] as? String == id } }
  }

  private static func settles(_ action: String?) -> Bool { action != nil && action != notYet && action != open && action != undo }

  private static func isSettled(_ item: JSON, _ state: ReminderState) -> Bool {
    let about = item["about"] as? [String] ?? []
    return !about.isEmpty && state.settled.isSuperset(of: about)
  }

  /** Some of what it names was done since the plan was made: its other words. */
  private static func withChanges(_ item: JSON, _ state: ReminderState) -> JSON {
    guard let changed = item["changed"] as? JSON, !state.settled.isDisjoint(with: item["about"] as? [String] ?? []) else { return item }
    return item.merging(changed) { $1 }
  }

  /** Whether it is for someone this many days away: fewer come the longer nobody answers, then none. */
  private static func isAllowed(_ item: JSON, _ state: ReminderState) -> Bool {
    guard let away = item["away"] as? [Int], away.count == 2 else { return true }
    guard let engaged = state.engagedOn, let at = item["at"] as? String else { return away[0] == 0 }
    let days = max(0, WallClock.days(from: engaged, to: String(at.prefix(10))))
    return days >= away[0] && days <= away[1]
  }

  private static func nudge(for item: JSON, _ now: Date) -> JSON? {
    guard var nudge = item["nudge"] as? JSON, let latest = WallClock.date(nudge["latest"] as? String) else { return nil }
    let at = min(now.addingTimeInterval(Double(nudge["after"] as? Int ?? 0) * 60), latest)
    guard at.timeIntervalSince(now) >= nudgeLeast else { return nil }
    nudge["id"] = "\(item["id"] as? String ?? "")/nudge"
    nudge["at"] = WallClock.string(at)
    for key in ["about", "data", "url"] { nudge[key] = item[key] }
    return nudge
  }

  /** Those still ahead that should come, soonest first. */
  private static func upcoming(_ plan: JSON, _ state: ReminderState, _ now: Date) -> [JSON] {
    all(plan, state)
      .filter { !isSettled($0, state) && isAllowed($0, state) }
      .compactMap { item in WallClock.date(item["at"] as? String).map { ($0, item) } }
      .filter { $0.0 > now }
      .sorted { $0.0 < $1.0 }
      .map(\.1)
  }

  // MARK: - iOS's own list

  /** Sets the next ones, and takes away what is logged, over or no longer planned. */
  private static func refill(done: (() -> Void)? = nil) {
    guard let plan = ReminderStore.plan else {
      done?()
      return
    }
    var state = ReminderStore.state
    let now = Date()
    state.nudges = state.nudges.filter { (WallClock.date($0["gone"] as? String) ?? .distantPast) > now }
    ReminderStore.state = state

    let wanted = upcoming(plan, state, now).prefix(most).compactMap { request(withChanges($0, state), plan) }
    let ids = Set(wanted.map(\.identifier))
    turn += 1
    let mine = turn
    withOurs { pending, shown in
      guard mine == turn else {
        done?()
        return
      }
      center.removePendingNotificationRequests(withIdentifiers: pending.filter { !ids.contains($0) })
      // Judged by what each one asked, since the plan may have something else in its place by now
      center.removeDeliveredNotifications(withIdentifiers: shown.filter { one in
        guard let item = asRead(one.request.content.userInfo["asShown"] as? String) else { return true }
        return isSettled(item, state) || (WallClock.date(item["gone"] as? String) ?? .distantPast) <= now
      }.map(\.request.identifier))
      // Adding one with the same id replaces it, so there is never a moment with none set
      let group = DispatchGroup()
      for request in wanted {
        group.enter()
        center.add(request) { _ in group.leave() }
      }
      group.notify(queue: queue) { done?() }
    }
  }

  private static func withOurs(_ use: @escaping (_ pending: [String], _ shown: [UNNotification]) -> Void) {
    center.getPendingNotificationRequests { pending in
      center.getDeliveredNotifications { shown in
        queue.async {
          use(pending.map(\.identifier).filter { $0.hasPrefix(prefix) }, shown.filter { $0.request.identifier.hasPrefix(prefix) })
        }
      }
    }
  }

  private static func request(_ item: JSON, _ plan: JSON) -> UNNotificationRequest? {
    guard let id = item["id"] as? String, let at = item["at"] as? String, let parts = WallClock.parts(at) else { return nil }
    let content = UNMutableNotificationContent()
    content.title = item["title"] as? String ?? ""
    content.body = item["body"] as? String ?? ""
    // The nudge and the evening only appear; a prayer's first asking makes a sound
    if channel(item, plan)?["headsUp"] as? Bool == true { content.sound = .default }
    content.categoryIdentifier = category(item["actions"] as? [JSON] ?? [])
    let asShown = (try? JSONSerialization.data(withJSONObject: item)).map { String(decoding: $0, as: UTF8.self) } ?? ""
    content.userInfo = ["item": id, "url": item["url"] as? String ?? "", "asShown": asShown]
    return UNNotificationRequest(identifier: prefix + id, content: content, trigger: UNCalendarNotificationTrigger(dateMatching: parts, repeats: false))
  }

  private static func channel(_ item: JSON, _ plan: JSON) -> JSON? {
    (plan["channels"] as? [JSON])?.first { $0["id"] as? String == item["channel"] as? String }
  }

  /** iOS ties buttons to a named kind of notification: one for each set of buttons the plan uses. */
  private static func category(_ actions: [JSON]) -> String {
    "reminder|" + actions.map { "\($0["id"] as? String ?? "")=\($0["title"] as? String ?? "")" }.joined(separator: "|")
  }

  private static func registerCategories(_ plan: JSON) {
    let hidden = (plan["hidden"] as? JSON)?["body"] as? String ?? ""
    let items = plan["items"] as? [JSON] ?? []
    let sets = items.flatMap { item in
      [item["actions"], (item["changed"] as? JSON)?["actions"], (item["nudge"] as? JSON)?["actions"]].compactMap { $0 as? [JSON] }
    }
    var categories: [String: UNNotificationCategory] = [:]
    for actions in sets where categories[category(actions)] == nil {
      let buttons = actions.map { action -> UNNotificationAction in
        let id = action["id"] as? String ?? ""
        // Answered without opening the app or unlocking the phone, unless the button is to open it
        return UNNotificationAction(identifier: id, title: action["title"] as? String ?? "", options: id == open ? [.foreground] : [])
      }
      let id = category(actions)
      // Shown in place of the words on a phone that hides previews
      categories[id] = UNNotificationCategory(identifier: id, actions: buttons, intentIdentifiers: [], hiddenPreviewsBodyPlaceholder: hidden, options: [])
    }
    center.setNotificationCategories(Set(categories.values))
  }
}
