import Foundation

/**
 The pause through Shortcuts: iOS runs our action each time the other app opens, and these rules say
 whether a pause comes. Plain values in, plain values out, tested without a phone (Tests/). It reads the
 plan that Android's part reads (src/features/pause/plan.ts), but for what an iPhone doesn't tell us:
 how long an app was open.
 */
struct ShortcutPlan: Codable, Equatable {
  struct Card: Codable, Equatable {
    var kind: String
    var title: String?
    var body: String?
    var arabic: String?
    var source: String?
    var invite: String?
    var times: Int?
    var of: String?
    var done: String?
    var press: String?
    /** "Breathe in", "Breathe out". */
    var `in`: String?
    var out: String?
  }
  struct Words: Codable, Equatable {
    struct Prayer: Codable, Equatable { var first: String; var prayed: String }
    var before: String
    var leave: String
    var open: String
    var openIn: String
    var rest: String
    var prayer: Prayer
    /** When we can't open the app for them. */
    var openYourself: String
    /** An app that isn't in our list. */
    var other: String
  }

  var on: Bool
  /** Milliseconds, both. */
  var wait: Double
  var again: Double
  var season: PausePlan.Season?
  var hours: PausePlan.Hours?
  var prayers: PausePlan.Prayers?
  var cards: [Card]
  var words: Words
  var colors: [String: [String: String]]
}

struct ShortcutState: Codable, Equatable {
  /** App → until when it opens without a pause. */
  var open: [String: Date] = [:]
  /** Day → how often they left an app for now. How often they went on isn't kept. */
  var back: [String: Int] = [:]
  var prayed: [String] = []
  var restUntil: Date?
  /** iOS has run our action at least once: it is set up. */
  var ran = false
}

struct ShortcutRules {
  var plan: ShortcutPlan
  var state: ShortcutState
  var clock: PauseClock

  static let daysKept = 14
  static let prayersKept = 10

  init(plan: ShortcutPlan, state: ShortcutState, now: Date, zone: TimeZone = .current) {
    self.plan = plan
    self.state = state
    clock = PauseClock(now: now, zone: zone)
  }

  var prayer: PausePlan.Prayer? { clock.prayer(plan.prayers, prayed: state.prayed) }

  /** The app was just opened: whether the pause comes. One that they opened by choice a little while ago just opens, and so does the opening that we cause ourselves. */
  mutating func comes(before app: String) -> Bool {
    state.ran = true
    state.open = state.open.filter { $0.value > clock.now }
    guard plan.on, clock.isIn(plan.season), clock.isIn(plan.hours) else { return false }
    if let rest = state.restUntil, clock.now < rest { return false }
    guard state.open[app] != nil else { return true }
    go(to: app)
    return false
  }

  /** Never shorter than it takes to get there, or our own opening would ask again. */
  mutating func go(to app: String) { state.open[app] = clock.now.addingTimeInterval(max(plan.again / 1000, 60)) }

  mutating func leave() {
    state.back[clock.today, default: 0] += 1
    for day in state.back.keys.sorted().dropLast(Self.daysKept) { state.back[day] = nil }
  }

  mutating func rest() { state.restUntil = clock.endOfToday }

  mutating func havePrayed() {
    if let prayer { state.prayed = Array((state.prayed + [prayer.key]).sorted().suffix(Self.prayersKept)) }
  }
}
