import DeviceActivity
import FamilyControls
import Foundation
import ManagedSettings

extension DeviceActivityName {
  /** Every day, midnight to midnight: a new day, and each app's limit. */
  static let pauseDay = Self("pause.day")
  /** Until something changes by itself (PauseRules.nextChange). */
  static let pauseNext = Self("pause.next")
}

/** Puts Apple's page before the chosen apps, and takes it away, as PauseRules says. The app and every part of it do it the same way. */
enum PauseShields {
  private static let store = ManagedSettingsStore(named: ManagedSettingsStore.Name("pause"))
  private static let center = DeviceActivityCenter()
  /** Apple refuses anything shorter; a start in the past makes up for it. */
  private static let shortest: TimeInterval = 15 * 60
  /** Said before a limit. */
  static let warnMinutes = 5
  /** Apple takes no more in one shield. */
  static let most = 50

  static func key<T: Encodable>(_ token: T) -> String { (try? JSONEncoder().encode(token))?.base64EncodedString() ?? "" }
  private static func app(_ key: String) -> ApplicationToken? { Data(base64Encoded: key).flatMap { try? JSONDecoder().decode(ApplicationToken.self, from: $0) } }

  static var chosen: FamilyActivitySelection { PauseShelf.read(FamilyActivitySelection.self, .chosen) ?? FamilyActivitySelection() }

  static func rules(now: Date = Date()) -> PauseRules? {
    var can = PausePageCan()
    if #available(iOS 26.4, *) { can.menu = true }
    if #available(iOS 26.5, *) { can.openUs = true }
    return PauseShelf.read(PausePlan.self, .plan).map { PauseRules(plan: $0, state: PauseShelf.read(PauseState.self, .state) ?? PauseState(), now: now, can: can) }
  }

  /** What they chose in Apple's list, in an order that stays: the sealed name of each, and what kind of thing it is. */
  static func items() -> [[String: String]] {
    let chosen = chosen
    let all = chosen.applicationTokens.map { ("app", key($0)) } + chosen.categoryTokens.map { ("group", key($0)) } + chosen.webDomainTokens.map { ("site", key($0)) }
    return all.sorted { $0 < $1 }.map { ["kind": $0.0, "id": $0.1] }
  }

  /** The new plan, kept and carried out. */
  static func adopt(_ plan: PausePlan) {
    let old = PauseShelf.alone { () -> PausePlan? in
      let old = PauseShelf.read(PausePlan.self, .plan)
      PauseShelf.write(plan, .plan)
      return old
    }
    settle { if let old { $0.changed(from: old) } }
  }

  /** Reads the rules, lets `change` alter what happened, keeps it, and makes the phone match. */
  @discardableResult
  static func settle<T>(now: Date = Date(), _ change: (inout PauseRules) -> T) -> T? {
    PauseShelf.alone {
      guard var rules = rules(now: now) else {
        store.clearAllSettings()
        center.stopMonitoring()
        return nil
      }
      let answer = change(&rules)
      rules.tidy()
      PauseShelf.write(rules.state, .state)
      draw(rules)
      watch(rules)
      return answer
    }
  }
  static func settle() { settle { _ in } }

  private static func draw(_ rules: PauseRules) {
    let chosen = chosen
    let apps = chosen.applicationTokens.filter { rules.isClosed(key($0)) }
    let groups = chosen.categoryTokens.filter { rules.isClosed(key($0)) }
    let sites = chosen.webDomainTokens.filter { rules.isClosed(key($0)) }
    // An app that was opened out of a closed group of apps
    let open = Set(rules.state.open.filter { $0.value > rules.now }.keys.compactMap(app))
    store.shield.applications = apps.isEmpty ? nil : apps
    store.shield.applicationCategories = groups.isEmpty ? nil : .specific(groups, except: open)
    store.shield.webDomains = sites.isEmpty ? nil : sites
  }

  private static func watch(_ rules: PauseRules) {
    guard rules.plan.on, !rules.plan.apps.isEmpty else {
      center.stopMonitoring([.pauseDay, .pauseNext])
      PauseShelf.write([Watched](), .watched)
      return
    }
    watchDay(rules)
    watchNext(rules)
  }

  /** One limit that Apple counts for us. */
  private struct Watched: Codable, Equatable {
    var app: String
    var minutes: Int
  }

  /** Begun anew only when a limit changed: Apple starts counting again with it (before iOS 17.4 from nothing). */
  private static func watchDay(_ rules: PauseRules) {
    let chosen = chosen
    var events: [DeviceActivityEvent.Name: DeviceActivityEvent] = [:]
    var watched: [Watched] = []
    func add(_ key: String, apps: Set<ApplicationToken> = [], groups: Set<ActivityCategoryToken> = [], sites: Set<WebDomainToken> = []) {
      guard let limit = rules.plan.limits[key], rules.plan.apps.contains(key) else { return }
      let name = DeviceActivityEvent.Name("limit.\(watched.count)")
      let threshold = DateComponents(minute: limit.minutes)
      if #available(iOS 17.4, *) {
        events[name] = DeviceActivityEvent(applications: apps, categories: groups, webDomains: sites, threshold: threshold, includesPastActivity: true)
      } else {
        events[name] = DeviceActivityEvent(applications: apps, categories: groups, webDomains: sites, threshold: threshold)
      }
      watched.append(Watched(app: key, minutes: limit.minutes))
    }
    for (key, token) in chosen.applicationTokens.map({ (key($0), $0) }).sorted(by: { $0.0 < $1.0 }) { add(key, apps: [token]) }
    for (key, token) in chosen.categoryTokens.map({ (key($0), $0) }).sorted(by: { $0.0 < $1.0 }) { add(key, groups: [token]) }
    for (key, token) in chosen.webDomainTokens.map({ (key($0), $0) }).sorted(by: { $0.0 < $1.0 }) { add(key, sites: [token]) }
    if PauseShelf.read([Watched].self, .watched) == watched, center.activities.contains(.pauseDay) { return }
    let day = DeviceActivitySchedule(intervalStart: DateComponents(hour: 0, minute: 0), intervalEnd: DateComponents(hour: 23, minute: 59, second: 59), repeats: true, warningTime: DateComponents(minute: warnMinutes))
    if (try? center.startMonitoring(.pauseDay, during: day, events: events)) != nil { PauseShelf.write(watched, .watched) }
  }

  /** The app that an event ("limit.3") was about. */
  static func watched(_ event: DeviceActivityEvent.Name) -> String? {
    guard let n = Int(event.rawValue.replacingOccurrences(of: "limit.", with: "")), let all = PauseShelf.read([Watched].self, .watched), all.indices.contains(n) else { return nil }
    return all[n].app
  }

  private static func watchNext(_ rules: PauseRules) {
    guard let next = rules.nextChange else { return center.stopMonitoring([.pauseNext]) }
    // Whole seconds, rounded up: a second early would find the app still open, and nothing would call again.
    // By the time of day only (others found Apple's calls unreliable with a date in it), so never a whole day ahead
    let end = min(Date(timeIntervalSinceReferenceDate: next.timeIntervalSinceReferenceDate.rounded(.up) + 1), rules.now.addingTimeInterval(20 * 3600))
    let start = min(rules.now.addingTimeInterval(-60), end.addingTimeInterval(-Self.shortest - 60))
    let parts: Set<Calendar.Component> = [.hour, .minute, .second]
    let calendar = Calendar.current
    let once = DeviceActivitySchedule(intervalStart: calendar.dateComponents(parts, from: start), intervalEnd: calendar.dateComponents(parts, from: end), repeats: false)
    // The same again: left alone, because stopping one calls its end
    if center.schedule(for: .pauseNext)?.intervalEnd == once.intervalEnd { return }
    try? center.startMonitoring(.pauseNext, during: once)
  }
}
