import CryptoKit
import Foundation
import Security

/**
 Locks what the reminders keep, with a key of its own in the phone's Keychain.
 The Keychain gives it out once the phone was unlocked after a start, with the
 screen locked too, which is also when these files can first be read. It stays
 on this phone, and in no backup.
 */
enum ReminderLock {
  static func lock(_ text: Data, _ name: String) -> Data? {
    guard let key = key(making: true) else { return nil }
    return try? AES.GCM.seal(text, using: key, authenticating: Data(name.utf8)).combined
  }

  /** Nil for what this phone's key didn't lock. */
  static func open(_ locked: Data, _ name: String) -> Data? {
    guard let key = key(making: false), let box = try? AES.GCM.SealedBox(combined: locked) else { return nil }
    return try? AES.GCM.open(box, using: key, authenticating: Data(name.utf8))
  }

  private static let place: [CFString: Any] = [
    kSecClass: kSecClassGenericPassword,
    kSecAttrService: "muhasabah.reminders",
    kSecAttrAccount: "key",
  ]

  private static func key(making: Bool) -> SymmetricKey? {
    var found: CFTypeRef?
    let status = SecItemCopyMatching(place.merging([kSecReturnData: true]) { $1 } as CFDictionary, &found)
    if status == errSecSuccess, let data = found as? Data, data.count == 32 { return SymmetricKey(data: data) }
    // Any other answer than "there is none" (the phone wasn't unlocked yet) must not make a new one over it
    guard making, status == errSecItemNotFound else { return nil }
    let made = SymmetricKey(size: .bits256)
    let kept = made.withUnsafeBytes { Data($0) }
    let added = SecItemAdd(place.merging([kSecValueData: kept, kSecAttrAccessible: kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly]) { $1 } as CFDictionary, nil)
    return added == errSecSuccess ? made : nil
  }
}
