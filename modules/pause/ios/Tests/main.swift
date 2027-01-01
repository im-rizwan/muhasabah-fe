import Foundation

// The rules, tried without an iPhone: swiftc Shared/PauseRules.swift Shortcut/ShortcutRules.swift Tests/main.swift -o /tmp/t && /tmp/t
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

let words = PausePlan.Words(ask: "Do you want to open {app} now?", leave: "No, not now", open: "Open {app}", openFor: "For {m} minutes", again: "Press again to open {app}", prayFirst: "Pray first", prayed: "I’ve prayed", limitBody: "{app} opens again tomorrow.", limitClose: "Close {app}", limitMore: "10 more minutes", limitMenu: "More choices", limitChange: "Change or turn off this limit", soon: "5 minutes left", other: "this app")
let half = PausePlan.Limit(minutes: 30, title: "Your 30 minutes for today are over")
let base = PausePlan(on: true, apps: ["ig", "yt"], limits: [:], openFor: 15, choices: [5, 15, 30], more: 10, prayers: nil, cards: [], words: words, colors: [:])
func rules(_ now: String, _ can: PausePageCan = PausePageCan(), _ change: (inout PausePlan) -> Void = { _ in }, _ state: PauseState = PauseState()) -> PauseRules {
  var plan = base
  change(&plan)
  return PauseRules(plan: plan, state: state, now: at(now), zone: zone, can: can)
}
let noon = "2026-12-27 12:00"
let v264 = PausePageCan(menu: true), v265 = PausePageCan(menu: true, openUs: true)

check("closed while it's on", rules(noon).isClosed("ig"), true)
check("open while all is turned off", rules(noon) { $0.on = false }.isClosed("ig"), false)
check("an app without a rule opens as usual", rules(noon).isClosed("maps"), false)

// Going on, on an iPhone without the menu: two presses, then open for a while, then it asks again
var r = rules(noon)
check("the question", r.page(for: "ig", name: "Instagram"), PausePage(title: "Do you want to open Instagram now?", body: "", primary: "No, not now", secondary: "Open Instagram"))
check("the first press asks again", r.press(.secondary, on: "ig"), .drawAgain)
check("and says so", r.page(for: "ig", name: "Instagram").secondary, "Press again to open Instagram")
check("still closed", r.isClosed("ig"), true)
r.now = at("2026-12-27 12:00:20")
check("the second opens", r.press(.secondary, on: "ig"), .open)
check("open", r.isClosed("ig"), false)
check("only that app", r.isClosed("yt"), true)
check("told when it's over", r.nextChange, at("2026-12-27 12:15:20"))
r.now = at("2026-12-27 12:15:20")
check("then it asks again", r.isClosed("ig"), true)
var slow = rules(noon)
_ = slow.press(.secondary, on: "ig")
slow.now = at("2026-12-27 12:02")
check("a second press much later is a first one", slow.press(.secondary, on: "ig"), .drawAgain)

// With the menu
var menu = rules(noon, v264)
check("the times to choose from", menu.page(for: "ig", name: "Instagram").choices, ["For 5 minutes", "For 15 minutes", "For 30 minutes"])
check("one of them opens at once", menu.press(.choice(2), on: "ig"), .open)
check("for that time", menu.state.open["ig"], at("2026-12-27 12:30"))
check("a verse stands under the question", rules(noon) { $0.cards = ["Indeed"] }.page(for: "ig", name: "Instagram").body, "Indeed")
check("an app without a name", rules(noon, PausePageCan(), { $0.limits["ig"] = half }, PauseState(reached: ["ig": "2026-12-27"])).page(for: "ig", name: nil).body, "This app opens again tomorrow.")

var stranger = rules(noon, v264) { $0.limits["ig"] = half }
stranger.reached("ig")
check("a name that iOS made up locks nobody out", [stranger.press(.choice(0), on: "?") == .open, stranger.isClosed("ig"), stranger.isClosed("yt")], [true, false, false])

// Leaving
var left = rules(noon)
check("leaving closes the app", left.press(.primary, on: "ig"), .close)
check("and is counted, by day only", left.state.back, ["2026-12-27": 1])

// The prayer
let asr = PausePlan.Prayers(times: [.init(key: "2026-12-27/ASR", from: "2026-12-27T15:42", until: "2026-12-27T18:05", title: "It’s time for Asr")], done: [])
var pray = rules("2026-12-27 16:00", v264) { $0.prayers = asr }
check("the prayer comes first", pray.page(for: "ig", name: "Instagram"), PausePage(title: "It’s time for Asr", body: "Do you want to open Instagram now?", primary: "Pray first", secondary: "Open Instagram", choices: ["For 5 minutes", "For 15 minutes", "I’ve prayed"]))
check("“I’ve prayed” opens nothing", pray.press(.choice(2), on: "ig"), .drawAgain)
check("and it's quiet about it after", pray.page(for: "ig", name: "Instagram").title, "Do you want to open Instagram now?")
check("the app is still closed", pray.isClosed("ig"), true)
check("without the menu there are only the two buttons", rules("2026-12-27 16:00") { $0.prayers = asr }.page(for: "ig", name: "Instagram").choices, [])
check("quiet once logged", rules("2026-12-27 16:00") { $0.prayers = PausePlan.Prayers(times: asr.times, done: ["2026-12-27/ASR"]) }.prayer == nil, true)
check("quiet before its time", rules("2026-12-27 15:41") { $0.prayers = asr }.prayer == nil, true)

// The limit
let limited: (inout PausePlan) -> Void = { $0.limits["ig"] = half }
var day = rules(noon, PausePageCan(), limited)
check("opens without a question until then", [day.isClosed("ig"), day.isClosed("yt")], [false, true])
day.reached("ig")
check("closed for today", day.isClosed("ig"), true)
check("and says so", day.page(for: "ig", name: "Instagram"), PausePage(title: "Your 30 minutes for today are over", body: "Instagram opens again tomorrow.", primary: "Close Instagram", secondary: "10 more minutes"))
check("ten more with one press", day.press(.secondary, on: "ig"), .open)
check("until then", day.nextChange, at("2026-12-27 12:10"))
day.now = at("2026-12-27 12:10")
check("then closed again", day.isClosed("ig"), true)
check("as often as they like", day.press(.secondary, on: "ig"), .open)
day.now = at("2026-12-28 00:00:01")
check("tomorrow it opens as usual", day.isClosed("ig"), false)
var early = rules("2026-12-27 00:10", PausePageCan(), limited)
early.reached("ig")
check("half an hour can't be used up at ten past midnight", early.isOver("ig"), false)
var other = rules(noon, PausePageCan(), limited)
other.reached("yt")
check("no limit is reached where there is none", other.state.reached, [:])
var newest = rules(noon, v265, limited, PauseState(reached: ["ig": "2026-12-27"]))
check("where a button can open Muhasabah, the limit can be changed from there", newest.page(for: "ig", name: "Instagram").choices, ["10 more minutes", "Change or turn off this limit"])
check("it opens", newest.press(.choice(1), on: "ig"), .openUs)
check("on that app", newest.wanted, "ig")
check("which stays closed", newest.isClosed("ig"), true)
newest.now = at("2026-12-27 12:03")
check("much later they came for something else", newest.wanted, nil)
check("before 26.5 the button gives ten minutes", rules(noon, v264, limited, PauseState(reached: ["ig": "2026-12-27"])).page(for: "ig", name: "Instagram").choices, [])

// Another choice
var before = base
limited(&before)
var more = rules(noon, PausePageCan(), { $0.limits["ig"] = .init(minutes: 60, title: "") }, PauseState(open: ["yt": at("2026-12-27 12:05")], reached: ["ig": "2026-12-27"]))
more.changed(from: before)
check("a longer limit opens the app", more.isClosed("ig"), false)
check("the other one's time goes on", more.isClosed("yt"), false)
var same = rules(noon, PausePageCan(), limited, PauseState(reached: ["ig": "2026-12-27"]))
same.changed(from: before)
check("the same limit stays reached", same.isClosed("ig"), true)

var old = rules(noon, PausePageCan(), { _ in }, PauseState(open: ["a": at("2026-12-27 11:00"), "b": at("2026-12-27 13:00")], reached: ["a": "2026-12-26"], asked: ["a": at("2026-12-27 09:00")], wanted: .init(app: "a", at: at("2026-12-27 11:00"))))
old.tidy()
check("what is over is forgotten", old.state, PauseState(open: ["b": at("2026-12-27 13:00")]))

// Through Shortcuts: iOS runs our action at each opening, also at the one that we cause ourselves
let said = ShortcutPlan.Words(opening: "You’re opening {app}", ask: "Do you want to open {app} now?", leave: "No, not now", open: "Yes, open it", openIn: "You can open it in {n} seconds", openInOne: "You can open it in 1 second", prayer: .init(first: "Pray first", prayed: "I’ve prayed", open: "Open {app}", example: "It’s time for Isha"), openYourself: "Open it again", closed: "{app} stays closed for now", home: "Swipe up", other: "the app")
func byShortcut(_ now: String, _ state: ShortcutState = ShortcutState(), _ change: (inout ShortcutPlan) -> Void = { _ in }) -> ShortcutRules {
  var plan = ShortcutPlan(on: true, wait: 5000, again: 600_000, prayers: nil, cards: [], words: said, colors: [:])
  change(&plan)
  return ShortcutRules(plan: plan, state: state, now: at(now), zone: zone)
}
var s = byShortcut(noon)
check("the question comes", s.comes(before: "instagram"), true)
check("and it's known that the automation works", s.state.ran, true)
s.go(to: "instagram")
s = byShortcut("2026-12-27 12:00:02", s.state)
check("our own opening asks nothing: it doesn't go in a circle", s.comes(before: "instagram"), false)
check("another app is asked about", s.comes(before: "youtube"), true)
s = byShortcut("2026-12-27 12:09", s.state)
check("back within ten minutes, none", s.comes(before: "instagram"), false)
s = byShortcut("2026-12-27 12:18", s.state)
check("counted from the last time", s.comes(before: "instagram"), false)
s = byShortcut("2026-12-27 12:29", s.state)
check("then one again", s.comes(before: "instagram"), true)
var never = byShortcut(noon) { $0.again = 0 }
never.go(to: "x")
never = byShortcut("2026-12-27 12:00:50", never.state) { $0.again = 0 }
check("never a circle, whatever was chosen", never.comes(before: "x"), false)
var off = byShortcut(noon) { $0.on = false }
check("nothing while it's off", off.comes(before: "instagram"), false)
let evening: (inout ShortcutPlan) -> Void = {
  $0.prayers = .init(times: [.init(key: "2026-12-27/ISHA", from: "2026-12-27T19:20", until: "2026-12-28T00:10", title: "It’s time for Isha")], done: [])
}
var isha = byShortcut("2026-12-27 20:00", .init(), evening)
check("says which prayer is in", isha.prayer?.title, "It’s time for Isha")
isha.havePrayed()
check("until they've prayed", isha.prayer, nil)
isha.leave()
check("counts turning back", isha.state.back, ["2026-12-27": 1])

// Whether anything may be sent (PausePresence.swift). It never hears whether the pause is on
var we = Presence()
check("started by iOS, nobody here: nothing goes out", we.isQuiet(at(noon)), true)
check("someone comes", we.came(), true)
check("then all goes out", we.isQuiet(at(noon)), false)
we.left(at(noon))
check("their last entry still goes out", we.isQuiet(at("2026-12-27 12:00:20")), false)
check("and nothing later", we.isQuiet(at("2026-12-27 12:00:31")), true)
_ = we.came()
we.left(at(noon))
we.otherOpened()
check("the other app opened right after: nothing", we.isQuiet(at("2026-12-27 12:00:02")), true)
_ = we.came()
we.otherOpened()
check("the other app beside us, on an iPad: they are still here", we.isQuiet(at(noon)), false)
we.pauseBegins()
check("the pause in front isn't someone here", [we.came(), !we.isQuiet(at(noon))], [false, false])
we.pauseEnds()
check("gone on to the other app: nothing", we.isQuiet(at(noon)), true)
check("stayed with us: all of it", [we.came(), !we.isQuiet(at(noon))], [true, true])

print(failed == 0 ? "all fine" : "\(failed) failed")
exit(failed == 0 ? 0 : 1)
