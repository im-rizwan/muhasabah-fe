import Foundation

/**
 What decides which apps are closed on an iPhone, and what Apple's page before
 them says. Plain values in, plain values out: no Screen Time in here, so all of
 it is tested without a phone (Tests/). The same rules as PauseRules.kt, but for
 what Apple does differently: its page can't count seconds, so "Open" is pressed
 twice, and nobody tells us when an app is left, so one that was opened stays
 open for a time.
 */
struct PausePlan: Codable, Equatable {
  /** `from` and `until` are the clock on the wall, "2026-12-27T19:20". */
  struct Prayer: Codable, Equatable { var key: String; var from: String; var until: String; var title: String }
  struct Prayers: Codable, Equatable { var times: [Prayer]; var done: [String] }
  /** Minutes a day, and "Your 30 minutes for today are over". Without a limit the app asks first. */
  struct Limit: Codable, Equatable { var minutes: Int; var title: String }
  struct Words: Codable, Equatable {
    var ask: String
    var leave: String
    var open: String
    /** "For {m} minutes", in the menu of newer iPhones. */
    var openFor: String
    var again: String
    var prayFirst: String
    var prayed: String
    var limitBody: String
    var limitClose: String
    var limitMore: String
    /** The button that opens the menu with the two below it, where Apple lets a button open Muhasabah. */
    var limitMenu: String
    var limitChange: String
    /** Without the app's name: Apple doesn't tell us. */
    var soon: String
    /** An app whose name Apple doesn't give. */
    var other: String
  }

  var on: Bool
  /** The apps, groups of apps and websites with a rule, by the sealed name Apple gives each. */
  var apps: [String]
  var limits: [String: Limit]
  /** Minutes an app stays open where there is no menu; the choices of the menu; and what "10 more minutes" gives. */
  var openFor: Int
  var choices: [Int]
  var more: Int
  var prayers: Prayers?
  /** What can stand under the question, one of them each time. None: the page only asks. */
  var cards: [String]
  var words: Words
  var colors: [String: [String: String]]
}

/** What happened since. Apps are named by the token Apple gives for them: nobody can read an app's name out of it. */
struct PauseState: Codable, Equatable {
  /** The app whose limit they want to change, and when they pressed that. */
  struct Wanted: Codable, Equatable { var app: String; var at: Date }

  /** App → until when it is open by their own choice. */
  var open: [String: Date] = [:]
  /** App → the day on which its limit was reached. */
  var reached: [String: String] = [:]
  /** App → when "Open" was pressed the first time. */
  var asked: [String: Date] = [:]
  /** Day → how often they left an app for now. How often they went on isn't kept. */
  var back: [String: Int] = [:]
  var prayed: [String] = []
  var wanted: Wanted?
}

/** Apple's page: a title, a line, two buttons, and from iOS 26.4 on up to three choices under the second. */
struct PausePage: Equatable {
  var title: String
  var body: String
  var primary: String
  var secondary: String
  var choices: [String] = []
}

/** What Apple's page can do on this iPhone. */
struct PausePageCan {
  /** From iOS 26.4 on: a menu under the second button. */
  var menu = false
  /** From iOS 26.5 on: a button that opens Muhasabah. */
  var openUs = false
}

enum PausePress: Equatable { case primary, secondary, choice(Int) }
enum PauseAnswer: Equatable { case close, drawAgain, open, openUs }

/** What the time of day decides, for both ways an iPhone has: Apple's page, and the one through Shortcuts. */
struct PauseClock {
  var now: Date
  var zone: TimeZone = .current

  private func written(_ date: Date, _ format: String) -> String {
    let f = DateFormatter()
    f.calendar = Calendar(identifier: .gregorian)
    f.locale = Locale(identifier: "en_US_POSIX")
    f.timeZone = zone
    f.dateFormat = format
    return f.string(from: date)
  }
  var today: String { written(now, "yyyy-MM-dd") }
  var wall: String { written(now, "yyyy-MM-dd'T'HH:mm") }

  var endOfToday: Date {
    var calendar = Calendar(identifier: .gregorian)
    calendar.timeZone = zone
    return calendar.date(byAdding: .day, value: 1, to: calendar.startOfDay(for: now))!
  }

  /** The prayer that is in, unless it is logged or they said here that they prayed it. */
  func prayer(_ known: PausePlan.Prayers?, prayed: [String]) -> PausePlan.Prayer? {
    guard let known, let one = known.times.last(where: { $0.from <= wall && wall < $0.until }) else { return nil }
    return known.done.contains(one.key) || prayed.contains(one.key) ? nil : one
  }
}

struct PauseRules {
  var plan: PausePlan
  var state: PauseState
  var now: Date
  var zone: TimeZone = .current
  var can = PausePageCan()

  /** A second press counts for this long after the first. */
  static let askedFor: TimeInterval = 60
  /** They pressed "Change this limit", and Muhasabah opens on it. Later than this they came for something else. */
  static let wantedFor: TimeInterval = 120
  static let daysKept = 14
  static let prayersKept = 10

  private var clock: PauseClock { PauseClock(now: now, zone: zone) }
  var today: String { clock.today }
  var endOfToday: Date { clock.endOfToday }

  // MARK: What is closed

  private func isOpen(_ app: String) -> Bool { state.open[app].map { now < $0 } ?? false }
  func isOver(_ app: String) -> Bool { plan.limits[app] != nil && state.reached[app] == today }

  /** Whether Apple's page stands before an app now. An app with a limit doesn't ask: it closes once its time is over. */
  func isClosed(_ app: String) -> Bool {
    guard plan.on, plan.apps.contains(app), !isOpen(app) else { return false }
    return plan.limits[app] == nil || isOver(app)
  }

  /** When something changes next by itself: an app's time is over. Midnight has a call of its own. */
  var nextChange: Date? { plan.on ? state.open.values.filter { $0 > now }.min() : nil }

  // MARK: The page

  var prayer: PausePlan.Prayer? { clock.prayer(plan.prayers, prayed: state.prayed) }

  private func wasAsked(_ app: String) -> Bool { state.asked[app].map { now >= $0 && now.timeIntervalSince($0) <= Self.askedFor } ?? false }

  /** `name`: as Apple gives it for its page, and to nothing else of ours. */
  func page(for app: String, name: String?, pick: Int = Int.random(in: 0..<1000)) -> PausePage {
    let w = plan.words
    func named(_ s: String) -> String {
      if let name { return s.replacingOccurrences(of: "{app}", with: name) }
      let said = s.replacingOccurrences(of: "{app}", with: w.other)
      return said.prefix(1).uppercased() + said.dropFirst()
    }
    if isOver(app), let limit = plan.limits[app] {
      let menu = can.menu && can.openUs
      return PausePage(title: limit.title, body: named(w.limitBody), primary: named(w.limitClose), secondary: menu ? w.limitMenu : w.limitMore, choices: menu ? [w.limitMore, w.limitChange] : [])
    }
    let times = can.menu ? plan.choices.prefix(3).map { w.openFor.replacingOccurrences(of: "{m}", with: "\($0)") } : []
    let secondary = named(!can.menu && wasAsked(app) ? w.again : w.open)
    if let prayer {
      return PausePage(title: prayer.title, body: named(w.ask), primary: w.prayFirst, secondary: secondary, choices: can.menu ? times.prefix(2) + [w.prayed] : [])
    }
    return PausePage(title: named(w.ask), body: plan.cards.isEmpty ? "" : plan.cards[pick % plan.cards.count], primary: w.leave, secondary: secondary, choices: times)
  }

  /** A button was pressed. Changes `state`, and says what Apple's page does then. */
  mutating func press(_ press: PausePress, on app: String) -> PauseAnswer {
    if press == .primary {
      state.asked[app] = nil
      state.back[today, default: 0] += 1
      for day in state.back.keys.sorted().dropLast(Self.daysKept) { state.back[day] = nil }
      return .close
    }
    if isOver(app) {
      if press == .choice(1) {
        state.wanted = .init(app: app, at: now)
        return .openUs
      }
      return open(app, minutes: plan.more)
    }
    if case .choice(2) = press, let prayer {
      state.prayed = Array((state.prayed + [prayer.key]).sorted().suffix(Self.prayersKept))
      return .drawAgain
    }
    // Choosing a time from the menu is two presses already
    if case .choice(let n) = press { return open(app, minutes: plan.choices.indices.contains(n) ? plan.choices[n] : plan.openFor) }
    if !wasAsked(app) {
      state.asked[app] = now
      return .drawAgain
    }
    return open(app, minutes: plan.openFor)
  }

  /** iOS is known to give a button now and then another name than the one that was chosen. Nobody may be locked out by that: then all that is closed opens. */
  private mutating func open(_ app: String, minutes: Int) -> PauseAnswer {
    let until = now.addingTimeInterval(Double(max(minutes, 1)) * 60)
    for one in plan.apps.contains(app) ? [app] : [app] + plan.apps.filter({ isClosed($0) }) { state.open[one] = until }
    state.asked[app] = nil
    return .open
  }

  // MARK: What happened

  /**
   Apple says that an app's limit is reached. iOS 26 is known to say so far too
   early at times, so it isn't believed when the day itself is younger than the limit.
   */
  mutating func reached(_ app: String) {
    guard let limit = plan.limits[app], endOfToday.timeIntervalSince(now) <= 86_400 - Double(limit.minutes) * 60 else { return }
    state.reached[app] = today
  }

  /** They chose something else for an app: what happened under the old rule is forgotten. Apple says again when the new limit is reached. */
  mutating func changed(from old: PausePlan) {
    for app in Set(old.apps).union(plan.apps) where old.on != plan.on || old.apps.contains(app) != plan.apps.contains(app) || old.limits[app]?.minutes != plan.limits[app]?.minutes {
      state.reached[app] = nil
      state.open[app] = nil
      state.asked[app] = nil
    }
  }

  /** The app whose limit they pressed to change, while that is what they came for. */
  var wanted: String? { state.wanted.flatMap { now.timeIntervalSince($0.at) <= Self.wantedFor ? $0.app : nil } }

  /** What is over is forgotten. */
  mutating func tidy() {
    state.open = state.open.filter { $0.value > now }
    state.asked = state.asked.filter { now.timeIntervalSince($0.value) < 3600 }
    state.reached = state.reached.filter { $0.value == today }
    if wanted == nil { state.wanted = nil }
  }
}
