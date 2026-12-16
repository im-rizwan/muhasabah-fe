import type { MMKV } from 'react-native-mmkv';

/**
 * Fast synchronous key-value storage on the device (MMKV), for app data that
 * isn't secret: the offline queue, sync times. Tokens and the last email stay
 * in the keychain (secure-storage.ts).
 *
 * MMKV needs its native module (a development or store build). It is loaded
 * lazily because importing it throws where that module is missing (Expo Go,
 * Jest); there we fall back to memory, so the app still runs, and the queue
 * doesn't survive a restart. `persistent` says which one you got: the sync
 * engine reports it in `useSyncStatus().storedOnDevice`, so a store build
 * that somehow lacks MMKV shows it in Settings instead of losing writes silently.
 */
export interface KeyValueStorage {
  /** False when the data lives in memory only (MMKV unavailable) and is lost when the app closes. */
  readonly persistent: boolean;
  getString(key: string): string | undefined;
  set(key: string, value: string): void;
  remove(key: string): void;
}

export function memoryStorage(): KeyValueStorage {
  const map = new Map<string, string>();
  return {
    persistent: false,
    getString: (key) => map.get(key),
    set: (key, value) => void map.set(key, value),
    remove: (key) => void map.delete(key),
  };
}

export function createKeyValueStorage(id: string): KeyValueStorage {
  let mmkv: MMKV;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { createMMKV } = require('react-native-mmkv') as typeof import('react-native-mmkv');
    mmkv = createMMKV({ id });
  } catch (error) {
    if (__DEV__) console.warn(`[storage] MMKV unavailable for "${id}", keeping data in memory only`, error);
    return memoryStorage();
  }
  return {
    persistent: true,
    getString: (key) => mmkv.getString(key),
    set: (key, value) => mmkv.set(key, value),
    remove: (key) => void mmkv.remove(key),
  };
}
