import { secureStorage } from '@/services/secure-storage';
import type { Cipher } from './format';
import { phoneKeyStore, type KeyStore } from './held';

/** One account's key on this phone: in the Keychain or Keystore, for this phone only. The web has its own (key-store.web.ts). */
export const keyStore = <Key>(cipher: Cipher<Key>, userId: string): KeyStore<Key> => {
  const name = `muhasabah.vault.${userId}`;
  return phoneKeyStore(cipher, { get: () => secureStorage.get(name), set: (value) => secureStorage.set(name, value), remove: () => secureStorage.remove(name) });
};
