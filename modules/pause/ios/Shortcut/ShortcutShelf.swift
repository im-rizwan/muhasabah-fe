import CryptoKit
import Foundation
import Security

/**
 What the pause through Shortcuts keeps: the plan, and what happened since. Locked with a key of its own in
 the Keychain that stays on this iPhone, in no backup. When it can't be locked or opened, there is no pause.
 */
final class ShortcutShelf {
  static let shared = ShortcutShelf()
  private enum File: String { case plan, state }

  private let lock = NSRecursiveLock()
  private var known: (plan: ShortcutPlan?, state: ShortcutState)?

  private func alone<T>(_ work: () -> T) -> T {
    lock.lock()
    defer { lock.unlock() }
    return work()
  }

  private func read() -> (plan: ShortcutPlan?, state: ShortcutState) {
    if let known { return known }
    let read = (plan: open(ShortcutPlan.self, .plan), state: open(ShortcutState.self, .state) ?? ShortcutState())
    // Before the iPhone was unlocked after a start nothing can be opened: asked again then
    if read.plan != nil { known = read }
    return read
  }

  var plan: ShortcutPlan? { alone { read().plan } }
  var state: ShortcutState { alone { read().state } }

  func setPlan(_ plan: ShortcutPlan) {
    alone {
      let state = read().state
      known = (plan, state)
      write(plan, .plan)
    }
  }

  func change(_ change: (inout ShortcutState) -> Void) {
    alone {
      var (plan, state) = read()
      let before = state
      change(&state)
      guard state != before else { return }
      known = (plan, state)
      write(state, .state)
    }
  }

  func clear() {
    alone {
      known = nil
      if let folder { try? FileManager.default.removeItem(at: folder) }
    }
  }

  // MARK: Files

  private var folder: URL? {
    guard var url = try? FileManager.default.url(for: .applicationSupportDirectory, in: .userDomainMask, appropriateFor: nil, create: true).appendingPathComponent("pause", isDirectory: true) else { return nil }
    try? FileManager.default.createDirectory(at: url, withIntermediateDirectories: true)
    var values = URLResourceValues()
    values.isExcludedFromBackup = true
    try? url.setResourceValues(values)
    return url
  }

  private func open<T: Decodable>(_ type: T.Type, _ file: File) -> T? {
    guard let url = folder?.appendingPathComponent(file.rawValue), let locked = try? Data(contentsOf: url), let key = key(making: false),
      let box = try? AES.GCM.SealedBox(combined: locked), let data = try? AES.GCM.open(box, using: key, authenticating: Data(file.rawValue.utf8)) else { return nil }
    return try? JSONDecoder().decode(type, from: data)
  }

  private func write<T: Encodable>(_ value: T, _ file: File) {
    guard let url = folder?.appendingPathComponent(file.rawValue) else { return }
    guard let data = try? JSONEncoder().encode(value), let key = key(making: true), let locked = try? AES.GCM.seal(data, using: key, authenticating: Data(file.rawValue.utf8)).combined else {
      // Never written open
      try? FileManager.default.removeItem(at: url)
      return
    }
    try? locked.write(to: url, options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
  }

  private let place: [CFString: Any] = [kSecClass: kSecClassGenericPassword, kSecAttrService: "muhasabah.pause", kSecAttrAccount: "key"]

  private func key(making: Bool) -> SymmetricKey? {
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
}
