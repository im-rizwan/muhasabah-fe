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
    get { read("plan") }
    set { write(newValue, "plan") }
  }

  static var state: ReminderState {
    get { ReminderState(json: read("state") ?? [:]) }
    set { write(newValue.json, "state") }
  }

  static func clear() {
    unsaved = [:]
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
  private static var unsaved: [String: JSON] = [:]

  private static func read(_ name: String) -> JSON? {
    if let kept = unsaved[name] { return kept }
    guard let locked = try? Data(contentsOf: file(name)), let data = ReminderLock.open(locked, name) else { return nil }
    return (try? JSONSerialization.jsonObject(with: data)) as? JSON
  }

  private static func file(_ name: String) -> URL { folder.appendingPathComponent("\(name).locked") }

  private static func write(_ value: JSON?, _ name: String) {
    unsaved[name] = nil
    let url = file(name)
    guard let value else {
      try? FileManager.default.removeItem(at: url)
      return
    }
    // What can't be locked is never written. iOS has the next reminders by then, so they come all the same
    guard let text = try? JSONSerialization.data(withJSONObject: value), let data = ReminderLock.lock(text, name) else {
      NSLog("[reminders] couldn't lock \(name)")
      unsaved[name] = value
      try? FileManager.default.removeItem(at: url)
      return
    }
    do {
      try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
      try data.write(to: url, options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
      // Not worth a place in the phone's backup: the plan is made again on the next opening
      var kept = folder
      var values = URLResourceValues()
      values.isExcludedFromBackup = true
      try? kept.setResourceValues(values)
    } catch {
      NSLog("[reminders] couldn't save \(name): \(error.localizedDescription)")
    }
  }
}

/** Everything that changes between two plans. */
struct ReminderState {
  var json: JSON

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
