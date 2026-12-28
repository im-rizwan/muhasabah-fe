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

  static func key<T: Encodable>(_ token: T) -> String { (try? JSONEncoder().encode(token))?.base64EncodedString() ?? "" }
  private static func app(_ key: String) -> ApplicationToken? { Data(base64Encoded: key).flatMap { try? JSONDecoder().decode(ApplicationToken.self, from: $0) } }

  static var chosen: FamilyActivitySelection { PauseShelf.read(FamilyActivitySelection.self, .chosen) ?? FamilyActivitySelection() }

  static func rules(now: Date = Date()) -> PauseRules? {
    PauseShelf.read(PausePlan.self, .plan).map { PauseRules(plan: $0, state: PauseShelf.read(PauseState.self, .state) ?? PauseState(), now: now) }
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
    let chosen = chosen
    let anything = !chosen.applicationTokens.isEmpty || !chosen.categoryTokens.isEmpty || !chosen.webDomainTokens.isEmpty
    guard rules.plan.on, anything else {
      center.stopMonitoring([.pauseDay, .pauseNext])
      PauseShelf.write([String](), .watched)
      return
    }
    watchDay(rules, chosen)
    watchNext(rules)
  }

  /** Begun anew only when a limit or the choice changed: Apple starts counting again with it (before iOS 17.4 from nothing). */
  private static func watchDay(_ rules: PauseRules, _ chosen: FamilyActivitySelection) {
    let apps = rules.plan.limit > 0 ? chosen.applicationTokens.map { (key($0), Set([$0]), Set<ActivityCategoryToken>()) } : []
    let groups = rules.plan.limit > 0 ? chosen.categoryTokens.map { (key($0), Set<ApplicationToken>(), Set([$0])) } : []
    let each = (apps + groups).sorted { $0.0 < $1.0 }
    let signature = ["\(rules.plan.limit)"] + each.map(\.0)
    if PauseShelf.read([String].self, .watched) == signature, center.activities.contains(.pauseDay) { return }
    var events: [DeviceActivityEvent.Name: DeviceActivityEvent] = [:]
    let threshold = DateComponents(minute: rules.plan.limit)
    for (n, one) in each.enumerated() {
      let name = DeviceActivityEvent.Name("limit.\(n)")
      if #available(iOS 17.4, *) {
        events[name] = DeviceActivityEvent(applications: one.1, categories: one.2, threshold: threshold, includesPastActivity: true)
      } else {
        events[name] = DeviceActivityEvent(applications: one.1, categories: one.2, threshold: threshold)
      }
    }
    let day = DeviceActivitySchedule(intervalStart: DateComponents(hour: 0, minute: 0), intervalEnd: DateComponents(hour: 23, minute: 59, second: 59), repeats: true, warningTime: DateComponents(minute: warnMinutes))
    if (try? center.startMonitoring(.pauseDay, during: day, events: events)) != nil { PauseShelf.write(signature, .watched) }
  }

  /** The key of the app that an event ("limit.3") was about. */
  static func watched(_ event: DeviceActivityEvent.Name) -> String? {
    guard let n = Int(event.rawValue.replacingOccurrences(of: "limit.", with: "")), let all = PauseShelf.read([String].self, .watched), all.indices.contains(n + 1) else { return nil }
    return all[n + 1]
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
