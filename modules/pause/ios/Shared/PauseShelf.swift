import CryptoKit
import Foundation
import Security

/**
 What the app and three of Apple's four small parts of it share: files in a folder that
 only they can open (an app group). Written whole or not at all, and never in a
 backup. Each is locked with a key that stays on this iPhone, in the part of the Keychain
 that the same group shares. It opens once the iPhone was unlocked after a start, because
 Apple's page has to come with the screen just opened. What can't be locked isn't written.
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
    guard let url = folder?.appendingPathComponent(file.rawValue), let locked = try? Data(contentsOf: url), let key = key(making: false),
      let box = try? AES.GCM.SealedBox(combined: locked), let data = try? AES.GCM.open(box, using: key, authenticating: Data(file.rawValue.utf8)) else { return nil }
    return try? JSONDecoder().decode(type, from: data)
  }

  @discardableResult
  static func write<T: Encodable>(_ value: T, _ file: File) -> Bool {
    guard let url = folder?.appendingPathComponent(file.rawValue), let data = try? JSONEncoder().encode(value), let key = key(making: true),
      let locked = try? AES.GCM.seal(data, using: key, authenticating: Data(file.rawValue.utf8)).combined else { return false }
    return (try? locked.write(to: url, options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])) != nil
  }

  // MARK: The key

  private static let place: [CFString: Any] = [kSecClass: kSecClassGenericPassword, kSecAttrService: "muhasabah.pause.shared", kSecAttrAccount: "key", kSecAttrAccessGroup: group]

  private static func key(making: Bool) -> SymmetricKey? {
    var found: CFTypeRef?
    let status = SecItemCopyMatching(place.merging([kSecReturnData: true]) { $1 } as CFDictionary, &found)
    if status == errSecSuccess, let data = found as? Data, data.count == 32 { return SymmetricKey(data: data) }
    // Any other answer than "there is none" must not make a new one over it
    guard making, status == errSecItemNotFound else { return nil }
    let made = SymmetricKey(size: .bits256)
    let kept = made.withUnsafeBytes { Data($0) }
    let added = SecItemAdd(place.merging([kSecValueData: kept, kSecAttrAccessible: kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly]) { $1 } as CFDictionary, nil)
    return added == errSecSuccess ? made : nil
  }

  static func clear() {
    if let folder { try? FileManager.default.removeItem(at: folder) }
    SecItemDelete(place as CFDictionary)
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
