import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

/**
 * Keychain / Keystore storage for tokens and the last email.
 *
 * expo-secure-store has no web implementation. The web build exists only to
 * preview screens during development, so there it falls back to
 * sessionStorage (cleared when the tab closes). Never ship a web build that
 * holds real tokens this way.
 */
const web = Platform.OS === 'web';

const OPTIONS: SecureStore.SecureStoreOptions = {
  // Readable after the first unlock so a refresh can run if the app wakes in the background
  keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,
};

export const secureStorage = {
  async get(key: string): Promise<string | null> {
    if (web) return globalThis.sessionStorage?.getItem(key) ?? null;
    try {
      return await SecureStore.getItemAsync(key, OPTIONS);
    } catch {
      // A keychain item that can't be read (e.g. restored to a new device) is treated as absent
      return null;
    }
  },
  async set(key: string, value: string): Promise<void> {
    if (web) {
      globalThis.sessionStorage?.setItem(key, value);
      return;
    }
    await SecureStore.setItemAsync(key, value, OPTIONS);
  },
  async remove(key: string): Promise<void> {
    if (web) {
      globalThis.sessionStorage?.removeItem(key);
      return;
    }
    await SecureStore.deleteItemAsync(key, OPTIONS);
  },
};
