import { getRandomBytes } from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';

/**
 * The key this phone locks its own files with: the entries, the queue and
 * anything else kept in a file. It is made here, stays in the Keychain or
 * Keystore, and is never part of a backup. So Apple's or Google's copy of the
 * phone holds the files, but nobody can read them there, and neither can
 * another phone they are restored to.
 *
 * It has nothing to do with the account's key (vault/), which other devices share.
 */
const NAME = 'device-key.v1';
const OPTIONS: SecureStore.SecureStoreOptions = {
  // After the first unlock since a restart, so a reminder's answer can be saved while the phone is locked
  keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,
};

let held: string | null = null;

/** 64 letters and digits. Throws when the Keychain can't be read: files must never be started over because of that. */
export function deviceKey(): string {
  if (held) return held;
  const kept = SecureStore.getItem(NAME, OPTIONS);
  if (kept) return (held = kept);
  const made = [...getRandomBytes(32)].map((b) => b.toString(16).padStart(2, '0')).join('');
  SecureStore.setItem(NAME, made, OPTIONS);
  // One that didn't stay would lock the files for good
  if (SecureStore.getItem(NAME, OPTIONS) !== made) throw new Error('The device key could not be kept');
  return (held = made);
}
