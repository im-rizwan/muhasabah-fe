import Foundation

/**
 What the app and Apple's four small parts of it share: files in a folder that
 only they can open (an app group). Written whole or not at all, never in a
 backup, and locked by the iPhone until it was unlocked once after a start,
 because Apple's page has to come with the screen just opened.
 */
enum PauseShelf {
  static let group = "group.com.muhasabah.app"

  enum File: String { case plan, state, chosen, watched }

  private static var folder: URL? {
    guard let base = FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: group) else { return nil }
    var url = base.appendingPathComponent("pause", isDirectory: true)
    try? FileManager.default.createDirectory(at: url, withIntermediateDirectories: true)
    var values = URLResourceValues()
    values.isExcludedFromBackup = true
    try? url.setResourceValues(values)
    return url
  }

  static func read<T: Decodable>(_ type: T.Type, _ file: File) -> T? {
    guard let url = folder?.appendingPathComponent(file.rawValue), let data = try? Data(contentsOf: url) else { return nil }
    return try? JSONDecoder().decode(type, from: data)
  }

  @discardableResult
  static func write<T: Encodable>(_ value: T, _ file: File) -> Bool {
    guard let url = folder?.appendingPathComponent(file.rawValue), let data = try? JSONEncoder().encode(value) else { return false }
    return (try? data.write(to: url, options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])) != nil
  }

  static func clear() {
    if let folder { try? FileManager.default.removeItem(at: folder) }
  }

  /** One at a time, across the app and its parts: two of them can be called in the same moment. */
  static func alone<T>(_ work: () -> T) -> T {
    guard let path = folder?.appendingPathComponent("lock").path else { return work() }
    let handle = open(path, O_CREAT | O_RDWR, 0o600)
    guard handle >= 0 else { return work() }
    flock(handle, LOCK_EX)
    defer {
      flock(handle, LOCK_UN)
      close(handle)
    }
    return work()
  }
}
