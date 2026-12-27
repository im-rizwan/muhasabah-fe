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
  /** "One by one": settles nothing itself, and leads to the first question. */
  static let one = "one"

  /** iOS keeps the next 64 of an app and drops the rest. A few are left for nudges. */
  static let most = 60
  /** Of those, the next ones whatever they are; the rest of the room is for the prayers and the evening of the days after. */
  private static let nearest = 36
  /** A nudge sooner than this would be pestering. */
  private static let nudgeLeast: TimeInterval = 15 * 60
  /** Ours, among whatever else the app may one day show. */
  static let prefix = "reminder:"
  /** What follows an answer: a second later, so it's in no list of what is planned. */
  private static let after = "/then"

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
        center.removePendingNotificationRequests(withIdentifiers: pending.map(\.identifier))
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
      let tap = UUID().uuidString
      var pressed: JSON = [
        "id": tap,
        "item": itemId,
        "action": action,
        "at": Int(now.timeIntervalSince1970 * 1000),
        "owner": ReminderStore.plan?["owner"] as? String ?? "",
        "about": about,
        "data": item?["data"] as? JSON ?? [:]
      ]
      if let root = item?["root"] as? String { pressed["of"] = root }
      state.taps.append(pressed)
      if settles(action) { state.settled.formUnion(about) }
      if action == notYet, let item, let nudge = nudge(for: item, now) {
        state.nudges = state.nudges.filter { $0["id"] as? String != nudge["id"] as? String } + [nudge]
      }
      ReminderStore.state = state
      let next = item.flatMap { following($0, action, tap, state, now) ?? talk($0, action, state) }
      // First what they are waiting for: setting the rest again can take a slow phone a while
      let both = DispatchGroup()
      if let next, let plan = ReminderStore.plan, let follows = request(next, plan, follows: true) {
        both.enter()
        center.add(follows) { _ in both.leave() }
      }
      both.enter()
      refill { both.leave() }
      both.notify(queue: queue, execute: done)
    }
  }

  /**
   What is asked next (`then` in src/features/reminders/item.ts): the first that isn't settled by now, carrying those
   after it. It keeps the id, the hour and the page of the reminder it follows.
   */
  private static func following(_ item: JSON, _ action: String, _ tap: String, _ state: ReminderState, _ now: Date) -> JSON? {
    guard let then = item["then"] as? JSON else { return nil }
    if let on = then["on"] as? [String], !on.contains(action) { return nil }
    let steps = then["items"] as? [JSON] ?? []
    guard let index = steps.firstIndex(where: { !isSettled($0, state) }) else { return nil }
    var next = steps[index]
    if next["then"] == nil, index < steps.count - 1 { next["then"] = ["items": Array(steps[(index + 1)...])] }
    for key in ["id", "tag", "channel", "at", "until", "gone", "url"] { next[key] = item[key] }
    // It belongs to the answer just given, and says what that logged
    if (next["data"] as? JSON)?["kind"] as? String == "place" {
      next["root"] = tap
      if let said = (item["said"] as? JSON)?[action] as? String { next["title"] = said }
    }
    if let lasts = next["lasts"] as? Int {
      let end = now.addingTimeInterval(Double(lasts + 1) * 60)
      if end < WallClock.date(item["gone"] as? String) ?? .distantFuture { next["gone"] = WallClock.string(end) }
    }
    return next
  }

  /** What was logged and what could come next that day, for those who want to be told. Elsewhere an answer needs no words here: iOS takes the reminder away. */
  private static func talk(_ item: JSON, _ action: String, _ state: ReminderState) -> JSON? {
    guard let said = (item["said"] as? JSON)?[action] as? String, let at = item["at"] as? String,
          let next = (ReminderStore.plan?["talk"] as? [JSON])?.first(where: { $0["day"] as? String == String(at.prefix(10)) && !isSettled($0, state) })
    else { return nil }
    var words: JSON = ["title": said, "body": next["body"] as? String ?? "", "actions": [JSON](), "about": [String]()]
    for key in ["id", "tag", "channel", "at", "gone", "url"] { words[key] = item[key] }
    return words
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

  private static func settles(_ action: String?) -> Bool { action != nil && action != notYet && action != open && action != undo && action != one }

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
    nudge["tag"] = tag(item)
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

  /** Those with the same one are about the same thing. */
  private static func tag(_ item: JSON) -> String { item["tag"] as? String ?? item["id"] as? String ?? "" }

  /** As many as iOS holds. With many a day, the days after the next one or two keep what matters most: the prayers and the evening. */
  private static func fitting(_ items: [JSON]) -> [JSON] {
    guard items.count > most else { return items }
    let later = items.dropFirst(nearest)
    let core = later.filter { $0["core"] as? Bool == true }
    return Array((items.prefix(nearest) + core.prefix(most - nearest) + later.filter { $0["core"] as? Bool != true }).prefix(most))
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

    let wanted = fitting(upcoming(plan, state, now)).compactMap { request(withChanges($0, state), plan) }
    let ids = Set(wanted.map(\.identifier))
    turn += 1
    let mine = turn
    withOurs { waiting, shown in
      guard mine == turn else {
        done?()
        return
      }
      let pending = waiting.map(\.identifier)
      center.removePendingNotificationRequests(withIdentifiers: pending.filter { !ids.contains($0) && !$0.hasSuffix(after) })
      // Judged by what each one asked, since the plan may have something else in its place by now
      var newest: [String: Date] = [:]
      let read = shown.map { ($0, asRead($0.request.content.userInfo["asShown"] as? String)) }
      for (one, item) in read { if let item { newest[tag(item)] = max(newest[tag(item)] ?? .distantPast, one.date) } }
      center.removeDeliveredNotifications(withIdentifiers: read.filter { one, item in
        guard let item else { return true }
        // An older one about the same thing: the newer has taken its place
        return one.date < newest[tag(item)] ?? .distantPast || isSettled(item, state) || (WallClock.date(item["gone"] as? String) ?? .distantPast) <= now
      }.map(\.0.request.identifier))
      // Adding one with the same id replaces it, so there is never a moment with none set
      let group = DispatchGroup()
      // Those that wait as they should are left alone: after an answer that is nearly all of them
      let same = Set(waiting.compactMap { one in asShown(one).map { one.identifier + $0 } })
      for request in wanted where !same.contains(request.identifier + (asShown(request) ?? "")) {
        group.enter()
        center.add(request) { _ in group.leave() }
      }
      group.notify(queue: queue) { done?() }
    }
  }

  /** The whole reminder a request was made from; the same one always reads the same. */
  private static func asShown(_ request: UNNotificationRequest) -> String? { request.content.userInfo["asShown"] as? String }

  private static func withOurs(_ use: @escaping (_ pending: [UNNotificationRequest], _ shown: [UNNotification]) -> Void) {
    center.getPendingNotificationRequests { pending in
      center.getDeliveredNotifications { shown in
        queue.async {
          use(pending.filter { $0.identifier.hasPrefix(prefix) }, shown.filter { $0.request.identifier.hasPrefix(prefix) })
        }
      }
    }
  }

  /** `follows`: it comes right after an answer, without a sound, because the phone is in their hand. */
  private static func request(_ item: JSON, _ plan: JSON, follows: Bool = false) -> UNNotificationRequest? {
    guard let id = item["id"] as? String, let at = item["at"] as? String, let parts = WallClock.parts(at) else { return nil }
    let content = UNMutableNotificationContent()
    content.title = item["title"] as? String ?? ""
    content.body = item["body"] as? String ?? ""
    // The nudge and the evening only appear; a prayer's first asking makes a sound
    if !follows, channel(item, plan)?["headsUp"] as? Bool == true { content.sound = .default }
    content.threadIdentifier = tag(item)
    content.categoryIdentifier = category(item["actions"] as? [JSON] ?? [])
    let asShown = (try? JSONSerialization.data(withJSONObject: item, options: .sortedKeys)).map { String(decoding: $0, as: UTF8.self) } ?? ""
    content.userInfo = ["item": id, "url": item["url"] as? String ?? "", "asShown": asShown]
    if follows { return UNNotificationRequest(identifier: prefix + id + after, content: content, trigger: UNTimeIntervalNotificationTrigger(timeInterval: 1, repeats: false)) }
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
    func buttons(_ item: JSON) -> [[JSON]] {
      let own = [item["actions"], (item["changed"] as? JSON)?["actions"]].compactMap { $0 as? [JSON] }
      let steps = ((item["then"] as? JSON)?["items"] as? [JSON] ?? []) + [item["nudge"] as? JSON].compactMap { $0 }
      return own + steps.flatMap(buttons)
    }
    let sets = items.flatMap(buttons)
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
