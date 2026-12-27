import { sha256 } from '@noble/hashes/sha2';
import type { MMKV } from 'react-native-mmkv';
import { deviceKey } from './device-key';

/**
 * Fast synchronous key-value storage on the device (MMKV): the queue, and
 * small copies for a quick start. What it holds says something about a
 * person's day, and a phone's backup may take the file along, so it is locked
 * with the phone's own key (device-key.ts). Tokens and the last email stay in
 * the keychain (secure-storage.ts). The web has its own version.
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
  keys(): string[];
  /** Empties it, and the file with it. */
  clear(): void;
}

export function memoryStorage(): KeyValueStorage {
  const map = new Map<string, string>();
  return {
    persistent: false,
    getString: (key) => map.get(key),
    set: (key, value) => void map.set(key, value),
    remove: (key) => void map.delete(key),
    keys: () => [...map.keys()],
    clear: () => map.clear(),
  };
}

/** 32 characters, the most it takes: another key than the database's, from the same one. */
const fileKey = (): string => [...sha256(new TextEncoder().encode(`muhasabah files ${deviceKey()}`))].map((b) => b.toString(16).padStart(2, '0')).join('').slice(0, 32);

export function createKeyValueStorage(id: string): KeyValueStorage {
  let mmkv: MMKV;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { createMMKV, deleteMMKV, existsMMKV } = require('react-native-mmkv') as typeof import('react-native-mmkv');
    // Of versions before this one, which wrote it readable
    if (existsMMKV(id)) deleteMMKV(id);
    mmkv = createMMKV({ id: `${id}.locked`, encryptionKey: fileKey(), encryptionType: 'AES-256' });
  } catch (error) {
    if (__DEV__) console.warn(`[storage] MMKV unavailable for "${id}", keeping data in memory only`, error);
    return memoryStorage();
  }
  return {
    persistent: true,
    getString: (key) => mmkv.getString(key),
    set: (key, value) => mmkv.set(key, value),
    remove: (key) => void mmkv.remove(key),
    keys: () => mmkv.getAllKeys(),
    clear: () => mmkv.clearAll(),
  };
}
