import Foundation

typealias JSON = [String: Any]

/**
 The plan the app wrote and what has happened since, as two files in the app's
 own folder. Written whole and at once before anything else is done, so an
 answer is never lost, and readable while the phone is locked (after its first
 unlock), because that is where most answers are given. Both are locked
 (ReminderLock), because they name habits and prayers that were done.
 */
enum ReminderStore {
  static var plan: JSON? {
    get { unsavedPlan ?? opened(file("plan"), "plan") }
    set {
      unsavedPlan = nil
      // What can't be locked is never written. iOS has the next reminders by then, so they come all the same
      if let plan = newValue, write(plan, "plan") { return }
      unsavedPlan = newValue
      try? FileManager.default.removeItem(at: file("plan"))
    }
  }

  /** What happened so far. What the phone can't open just now is told apart from "nothing yet", so that nothing is written over it. */
  static var state: ReminderState {
    get {
      if let unsavedState { return unsavedState }
      let kept = opened(file("state"), "state")
      var state = ReminderState(json: kept ?? [:])
      state.isUnopened = kept == nil && FileManager.default.fileExists(atPath: file("state").path)
      for old in aside {
        guard let was = opened(old, "state") else { continue }
        state.join(was)
        state.joined.append(old)
      }
      return state
    }
    set {
      var state = newValue
      // Put aside until it can be opened: answers the app hasn't taken yet may be in it
      if state.isUnopened {
        guard (try? FileManager.default.moveItem(at: file("state"), to: folder.appendingPathComponent("state-\(UUID().uuidString).aside"))) != nil else {
          unsavedState = state
          return
        }
        state.isUnopened = false
      }
      guard write(state.json, "state") else {
        unsavedState = state
        return
      }
      unsavedState = nil
      for old in state.joined { try? FileManager.default.removeItem(at: old) }
    }
  }

  static func clear() {
    unsavedPlan = nil
    unsavedState = nil
    try? FileManager.default.removeItem(at: folder)
  }

  /** Versions before this one wrote them readable. */
  static func forgetReadable() {
    for name in ["plan.json", "state.json"] { try? FileManager.default.removeItem(at: folder.appendingPathComponent(name)) }
  }

  private static var folder: URL {
    let base = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
    return base.appendingPathComponent("reminders", isDirectory: true)
  }

  /** What couldn't be locked, for as long as iOS lets the app live. */
  private static var unsavedPlan: JSON?
  private static var unsavedState: ReminderState?

  /** Nil when there is none, and when the phone can't open it just now. */
  private static func opened(_ url: URL, _ name: String) -> JSON? {
    guard let locked = try? Data(contentsOf: url), let data = ReminderLock.open(locked, name) else { return nil }
    return (try? JSONSerialization.jsonObject(with: data)) as? JSON
  }

  private static var aside: [URL] {
    let all = (try? FileManager.default.contentsOfDirectory(at: folder, includingPropertiesForKeys: nil)) ?? []
    return all.filter { $0.pathExtension == "aside" }
  }

  private static func file(_ name: String) -> URL { folder.appendingPathComponent("\(name).locked") }

  private static func write(_ value: JSON, _ name: String) -> Bool {
    guard let text = try? JSONSerialization.data(withJSONObject: value), let data = ReminderLock.lock(text, name) else {
      NSLog("[reminders] couldn't lock \(name)")
      return false
    }
    do {
      try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
      try data.write(to: file(name), options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
      // Not worth a place in the phone's backup: the plan is made again on the next opening
      var kept = folder
      var values = URLResourceValues()
      values.isExcludedFromBackup = true
      try? kept.setResourceValues(values)
      return true
    } catch {
      NSLog("[reminders] couldn't save \(name): \(error.localizedDescription)")
      return false
    }
  }
}

/** Everything that changes between two plans. */
struct ReminderState {
  var json: JSON
  /** There is one on the phone that couldn't be opened just now. */
  var isUnopened = false
  /** What had been put aside and is in here again. */
  var joined: [URL] = []

  init(json: JSON) { self.json = json }

  /** One from before, which couldn't be opened then: its answers come first, and what was done stays done. */
  mutating func join(_ was: JSON) {
    let before = ReminderState(json: was)
    let here = Set(taps.compactMap { $0["id"] as? String })
    taps = before.taps.filter { !here.contains($0["id"] as? String ?? "") } + taps
    settled = settled.union(before.settled)
  }

  /** Answers the app hasn't taken yet, oldest first. */
  var taps: [JSON] {
    get { json["taps"] as? [JSON] ?? [] }
    set { json["taps"] = newValue }
  }

  /** What needs no reminder any more: logged, or left for today. */
  var settled: Set<String> {
    get { Set(json["settled"] as? [String] ?? []) }
    set { json["settled"] = Array(newValue) }
  }

  /** The gentle second askings, made by "Not yet". */
  var nudges: [JSON] {
    get { json["nudges"] as? [JSON] ?? [] }
    set { json["nudges"] = newValue }
  }

  /** The last day the person answered or opened the app. */
  var engagedOn: String? {
    get { json["engagedOn"] as? String }
    set { json["engagedOn"] = newValue }
  }
}

/**
 Times in the plan are the clock on the wall ("2026-12-22T16:27"), read in the
 phone's own zone: a reminder for the afternoon comes in the afternoon wherever
 the person is.
 */
enum WallClock {
  private static func formatter(_ format: String) -> DateFormatter {
    let f = DateFormatter()
    f.calendar = Calendar(identifier: .gregorian)
    f.locale = Locale(identifier: "en_US_POSIX")
    f.dateFormat = format
    return f
  }

  static func date(_ at: String?) -> Date? { at.flatMap { formatter("yyyy-MM-dd'T'HH:mm").date(from: $0) } }
  static func string(_ date: Date) -> String { formatter("yyyy-MM-dd'T'HH:mm").string(from: date) }
  static func day(_ date: Date) -> String { formatter("yyyy-MM-dd").string(from: date) }

  /** The same wall clock time, without a zone, so iOS keeps it when the phone travels. */
  static func parts(_ at: String) -> DateComponents? {
    let numbers = at.split(whereSeparator: { "-T:".contains($0) }).compactMap { Int($0) }
    guard numbers.count == 5 else { return nil }
    var c = DateComponents()
    c.calendar = Calendar(identifier: .gregorian)
    (c.year, c.month, c.day, c.hour, c.minute) = (numbers[0], numbers[1], numbers[2], numbers[3], numbers[4])
    return c
  }

  static func days(from: String, to: String) -> Int {
    let f = formatter("yyyy-MM-dd")
    guard let a = f.date(from: from), let b = f.date(from: to) else { return 0 }
    return Calendar(identifier: .gregorian).dateComponents([.day], from: a, to: b).day ?? 0
  }
}
