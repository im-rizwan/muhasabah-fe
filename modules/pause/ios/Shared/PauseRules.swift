import Foundation

/**
 What decides which apps are closed on an iPhone, and what Apple's page before
 them says. Plain values in, plain values out: no Screen Time in here, so all of
 it is tested without a phone (Tests/). The same rules as PauseRules.kt, but for
 what Apple does differently: its page can't count seconds, so "Open" is pressed
 twice, and an app that was opened stays open for a time chosen beforehand.
 */
struct PausePlan: Codable, Equatable {
  /** The first and the last day, "2027-02-08". */
  struct Season: Codable, Equatable { var from: String; var until: String }
  /** The clock on the wall, "2026-12-27T19:20"; in `otherwise` only the time. */
  struct Span: Codable, Equatable { var from: String; var until: String }
  struct Hours: Codable, Equatable { var spans: [Span]; var otherwise: Span }
  struct Prayer: Codable, Equatable { var key: String; var from: String; var until: String; var title: String; var body: String }
  struct Prayers: Codable, Equatable { var times: [Prayer]; var done: [String] }
  struct Card: Codable, Equatable { var title: String; var body: String }
  struct Words: Codable, Equatable {
    var leave: String
    var open: String
    /** "Open for {m} minutes", in the menu of newer iPhones. */
    var openFor: String
    var again: String
    var prayFirst: String
    var prayed: String
    var limitTitle: String
    var limitBody: String
    var limitLeave: String
    var limitLift: String
    /** After the first press: "Press again in a minute". */
    var limitWait: String
    var soon: String
  }

  var on: Bool
  /** "Open" asks for a second press. */
  var twice: Bool
  /** Minutes of each app in a day; 0 for none. */
  var limit: Int
  /** Minutes an app stays open, the first one for iPhones without the menu. At most three. */
  var openFor: [Int]
  var season: Season?
  var hours: Hours?
  var prayers: Prayers?
  var cards: [Card]
  var words: Words
  var colors: [String: [String: String]]
}

/** What happened since. Apps are named by the token Apple gives for them: nobody can read an app's name out of it. */
struct PauseState: Codable, Equatable {
  /** App → until when it is open by their own choice. */
  var open: [String: Date] = [:]
  /** App → the day on which its limit was reached. */
  var reached: [String: String] = [:]
  /** App → the day for which they lifted it. */
  var lifted: [String: String] = [:]
  /** App → when "Open" was pressed the first time. */
  var asked: [String: Date] = [:]
  /** Day → how often they left an app for now. How often they went on isn't kept. */
  var back: [String: Int] = [:]
  var prayed: [String] = []
}

/** Apple's page: a title, a line, two buttons, and from iOS 26.4 on up to three choices under the second. */
struct PausePage: Equatable {
  var title: String
  var body: String
  var primary: String
  var secondary: String
  var choices: [String] = []
}

enum PausePress: Equatable { case primary, secondary, choice(Int) }
enum PauseAnswer: Equatable { case close, drawAgain, open }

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

  func date(ofWall wall: String) -> Date? {
    let f = DateFormatter()
    f.calendar = Calendar(identifier: .gregorian)
    f.locale = Locale(identifier: "en_US_POSIX")
    f.timeZone = zone
    f.dateFormat = "yyyy-MM-dd'T'HH:mm"
    return f.date(from: wall)
  }

  var endOfToday: Date {
    var calendar = Calendar(identifier: .gregorian)
    calendar.timeZone = zone
    return calendar.date(byAdding: .day, value: 1, to: calendar.startOfDay(for: now))!
  }

  func isIn(_ season: PausePlan.Season?) -> Bool { season.map { $0.from <= today && today <= $0.until } ?? true }

  /** Past the last night that is known, by the clock. */
  func isIn(_ hours: PausePlan.Hours?) -> Bool {
    guard let hours else { return true }
    if hours.spans.contains(where: { $0.from <= wall && wall < $0.until }) { return true }
    if let last = hours.spans.map(\.until).max(), wall < last { return false }
    let time = String(wall.suffix(5))
    let (from, until) = (hours.otherwise.from, hours.otherwise.until)
    return from <= until ? from <= time && time < until : time >= from || time < until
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

  /** A second press counts for this long after the first. */
  static let askedFor: TimeInterval = 60
  /** Long enough to be a decision, and never longer. */
  static let liftAfter: TimeInterval = 60
  static let daysKept = 14

  // MARK: The clock

  private var clock: PauseClock { PauseClock(now: now, zone: zone) }
  var today: String { clock.today }
  var wall: String { clock.wall }
  func date(ofWall wall: String) -> Date? { clock.date(ofWall: wall) }
  var endOfToday: Date { clock.endOfToday }

  // MARK: What is closed

  var inSeason: Bool { clock.isIn(plan.season) }

  /** Within the hours they want pauses in. */
  var isTime: Bool { clock.isIn(plan.hours) }

  func isOver(_ app: String) -> Bool { plan.on && inSeason && plan.limit > 0 && state.reached[app] == today && state.lifted[app] != today }

  /** Whether Apple's page stands before an app now. */
  func isClosed(_ app: String) -> Bool {
    guard plan.on, inSeason else { return false }
    if isOver(app) { return true }
    guard isTime else { return false }
    return !(state.open[app].map { now < $0 } ?? false)
  }

  /** When something changes next by itself: an app's time is over, or the night begins or ends. Midnight has a call of its own. */
  var nextChange: Date? {
    guard plan.on, inSeason else { return nil }
    var next = state.open.values.filter { $0 > now }
    if let hours = plan.hours { next += hours.spans.flatMap { [date(ofWall: $0.from), date(ofWall: $0.until)] }.compactMap { $0 }.filter { $0 > now } }
    return next.min()
  }

  // MARK: The page

  var prayer: PausePlan.Prayer? { clock.prayer(plan.prayers, prayed: state.prayed) }

  private func wasAsked(_ app: String) -> Bool { state.asked[app].map { now >= $0 && now.timeIntervalSince($0) <= Self.askedFor } ?? false }

  /** `name`: as Apple gives it for its page, and to nothing else of ours. */
  func page(for app: String, name: String, pick: Int = Int.random(in: 0..<1000)) -> PausePage {
    let w = plan.words
    func named(_ s: String) -> String { s.replacingOccurrences(of: "{app}", with: name) }
    if isOver(app) {
      return PausePage(title: named(w.limitTitle), body: state.asked[app] == nil ? w.limitBody : w.limitWait, primary: w.limitLeave, secondary: w.limitLift)
    }
    let times = plan.openFor.prefix(3).map { w.openFor.replacingOccurrences(of: "{m}", with: "\($0)") }
    let again = plan.twice && wasAsked(app)
    let secondary = named(again ? w.again : w.open)
    if let prayer {
      return PausePage(title: prayer.title, body: prayer.body, primary: w.prayFirst, secondary: secondary, choices: times.prefix(2) + [w.prayed])
    }
    let card = plan.cards.isEmpty ? PausePlan.Card(title: named(w.open), body: "") : plan.cards[pick % plan.cards.count]
    return PausePage(title: card.title, body: card.body, primary: w.leave, secondary: secondary, choices: Array(times))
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
      if let asked = state.asked[app], now.timeIntervalSince(asked) >= Self.liftAfter {
        state.asked[app] = nil
        state.lifted[app] = today
        state.open[app] = endOfToday
        return .open
      }
      if state.asked[app] == nil { state.asked[app] = now }
      return .drawAgain
    }
    if case .choice(2) = press, let prayer {
      state.prayed = Array((state.prayed + [prayer.key]).sorted().suffix(10))
      return .drawAgain
    }
    // Choosing a time from the menu is two presses already
    if press == .secondary, plan.twice, !wasAsked(app) {
      state.asked[app] = now
      return .drawAgain
    }
    var which = 0
    if case .choice(let n) = press { which = n }
    let minutes = plan.openFor.indices.contains(which) ? plan.openFor[which] : plan.openFor.first ?? 5
    state.asked[app] = nil
    state.open[app] = now.addingTimeInterval(Double(minutes) * 60)
    return .open
  }

  /**
   Apple says that an app's limit is reached. iOS 26 is known to say so far too
   early at times, so it isn't believed when the day itself is younger than the limit.
   */
  mutating func reached(_ app: String) {
    guard plan.limit > 0, endOfToday.timeIntervalSince(now) <= 86_400 - Double(plan.limit) * 60 else { return }
    state.reached[app] = today
  }

  /** What is over is forgotten. */
  mutating func tidy() {
    state.open = state.open.filter { $0.value > now }
    state.asked = state.asked.filter { now.timeIntervalSince($0.value) < 3600 }
    state.reached = state.reached.filter { $0.value == today }
    state.lifted = state.lifted.filter { $0.value == today }
  }
}
