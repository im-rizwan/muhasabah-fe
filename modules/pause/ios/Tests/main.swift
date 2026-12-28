import Foundation

// The rules, tried without an iPhone: swiftc Shared/PauseRules.swift Tests/main.swift -o /tmp/t && /tmp/t
var failed = 0
func check<T: Equatable>(_ what: String, _ got: T, _ want: T) {
  if got == want { return print("ok   \(what)") }
  failed += 1
  print("FAIL \(what): \(got), not \(want)")
}

let zone = TimeZone(identifier: "Asia/Kolkata")!
let clock: DateFormatter = {
  let f = DateFormatter()
  f.locale = Locale(identifier: "en_US_POSIX")
  f.timeZone = zone
  f.dateFormat = "yyyy-MM-dd HH:mm:ss"
  return f
}()
func at(_ s: String) -> Date { clock.date(from: s.count == 16 ? s + ":00" : s)! }

let words = PausePlan.Words(leave: "Leave it for now", open: "Open {app}", openFor: "For {m} minutes", again: "Press again to open {app}", prayFirst: "Pray first", prayed: "I’ve prayed", limitTitle: "That’s {app} for today", limitBody: "It opens again tomorrow.", limitLeave: "Leave it until tomorrow", limitLift: "I need it today", limitWait: "Press once more in a minute.", soon: "5 minutes left")
let base = PausePlan(on: true, twice: true, limit: 0, openFor: [5, 15, 30], season: nil, hours: nil, prayers: nil, cards: [.init(title: "Is this what you want right now?", body: "")], words: words, colors: [:])
func rules(_ now: String, _ change: (inout PausePlan) -> Void = { _ in }, _ state: PauseState = PauseState()) -> PauseRules {
  var plan = base
  change(&plan)
  return PauseRules(plan: plan, state: state, now: at(now), zone: zone)
}
let noon = "2026-12-27 12:00"

check("closed while it's on", rules(noon).isClosed("ig"), true)
check("open while it's off", rules(noon) { $0.on = false }.isClosed("ig"), false)

// Going on: two presses, then open for a while, then closed again
var r = rules(noon)
check("the first press asks again", r.press(.secondary, on: "ig"), .drawAgain)
check("and says so", r.page(for: "ig", name: "Instagram").secondary, "Press again to open Instagram")
check("still closed", r.isClosed("ig"), true)
r.now = at("2026-12-27 12:00:20")
check("the second opens", r.press(.secondary, on: "ig"), .open)
check("open", r.isClosed("ig"), false)
check("only that app", r.isClosed("yt"), true)
check("told when it's over", r.nextChange, at("2026-12-27 12:05:20"))
r.now = at("2026-12-27 12:05:20")
check("then closed again", r.isClosed("ig"), true)
var slow = rules(noon)
_ = slow.press(.secondary, on: "ig")
slow.now = at("2026-12-27 12:02")
check("a second press much later is a first one", slow.press(.secondary, on: "ig"), .drawAgain)
var once = rules(noon) { $0.twice = false }
check("one press for someone who chose no wait", once.press(.secondary, on: "ig"), .open)
var menu = rules(noon)
check("a time from the menu opens at once", menu.press(.choice(1), on: "ig"), .open)
check("for that time", menu.state.open["ig"], at("2026-12-27 12:15"))

// Leaving
var left = rules(noon)
check("leaving closes the app", left.press(.primary, on: "ig"), .close)
check("and is counted, by day only", left.state.back, ["2026-12-27": 1])

// The prayer
let asr = PausePlan.Prayers(times: [.init(key: "2026-12-27/ASR", from: "2026-12-27T15:42", until: "2026-12-27T18:05", title: "Asr is in", body: "Until 6:05 PM")], done: [])
var pray = rules("2026-12-27 16:00") { $0.prayers = asr }
check("the prayer comes first", pray.page(for: "ig", name: "Instagram"), PausePage(title: "Asr is in", body: "Until 6:05 PM", primary: "Pray first", secondary: "Open Instagram", choices: ["For 5 minutes", "For 15 minutes", "I’ve prayed"]))
check("“I’ve prayed” opens nothing", pray.press(.choice(2), on: "ig"), .drawAgain)
check("and it's quiet about it after", pray.page(for: "ig", name: "Instagram").title, "Is this what you want right now?")
check("the app is still closed", pray.isClosed("ig"), true)
check("quiet once logged", rules("2026-12-27 16:00") { $0.prayers = PausePlan.Prayers(times: asr.times, done: ["2026-12-27/ASR"]) }.prayer == nil, true)
check("quiet before its time", rules("2026-12-27 15:41") { $0.prayers = asr }.prayer == nil, true)

// The limit
var day = rules(noon) { $0.limit = 30 }
day.reached("ig")
check("closed for today", day.isOver("ig"), true)
check("and says so", day.page(for: "ig", name: "Instagram").title, "That’s Instagram for today")
check("asking for it starts a minute", day.press(.secondary, on: "ig"), .drawAgain)
check("and tells them", day.page(for: "ig", name: "Instagram").body, "Press once more in a minute.")
day.now = at("2026-12-27 12:00:59")
check("not sooner", day.press(.secondary, on: "ig"), .drawAgain)
day.now = at("2026-12-27 12:01")
check("then it opens", day.press(.secondary, on: "ig"), .open)
check("for the rest of today", day.nextChange, at("2026-12-28 00:00"))
day.now = at("2026-12-28 00:00:01")
check("tomorrow it's only the pause again", [day.isOver("ig"), day.isClosed("ig")], [false, true])
var early = rules("2026-12-27 00:10") { $0.limit = 30 }
early.reached("ig")
check("half an hour can't be used up at ten past midnight", early.isOver("ig"), false)
var night = rules("2026-12-27 14:00", { $0.limit = 30; $0.hours = .init(spans: [], otherwise: .init(from: "22:00", until: "06:00")) })
check("by day open, for someone who wants pauses at night", night.isClosed("ig"), false)
night.reached("ig")
check("but a limit holds all day", night.isClosed("ig"), true)

// Night and season
let hours = PausePlan.Hours(spans: [.init(from: "2026-12-26T19:20", until: "2026-12-27T05:40"), .init(from: "2026-12-27T19:20", until: "2026-12-28T05:41")], otherwise: .init(from: "22:00", until: "06:00"))
let sleep: (inout PausePlan) -> Void = { $0.hours = hours }
check("from Isha to Fajr", ["2026-12-27 05:39", "2026-12-27 05:40", "2026-12-27 19:19", "2026-12-27 19:20"].map { rules($0, sleep).isClosed("ig") }, [true, false, false, true])
check("told when the night begins", rules(noon, sleep).nextChange, at("2026-12-27 19:20"))
check("by the clock past the last known night", ["2027-01-20 21:59", "2027-01-20 22:00", "2027-01-21 06:00"].map { rules($0, sleep).isClosed("ig") }, [false, true, false])
let ramadan: (inout PausePlan) -> Void = { $0.season = .init(from: "2027-02-08", until: "2027-03-09") }
check("only in its season", ["2027-02-07 23:59", "2027-02-08 00:00", "2027-03-09 23:59", "2027-03-10 00:00"].map { rules($0, ramadan).isClosed("ig") }, [false, true, true, false])

var old = rules(noon, { _ in }, PauseState(open: ["a": at("2026-12-27 11:00"), "b": at("2026-12-27 13:00")], reached: ["a": "2026-12-26"], lifted: ["a": "2026-12-26"], asked: ["a": at("2026-12-27 09:00")]))
old.tidy()
check("what is over is forgotten", old.state, PauseState(open: ["b": at("2026-12-27 13:00")]))

print(failed == 0 ? "all fine" : "\(failed) failed")
exit(failed == 0 ? 0 : 1)
