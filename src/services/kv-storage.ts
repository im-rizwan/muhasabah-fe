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
  /**
   * Leaves only `keep`, and nothing of the rest in the file either: removing a
   * key only writes down that it is gone, and what was there stays readable
   * for whoever has the phone's key. On a phone with no room left they stay
   * until the next time; forgetting itself never fails for that.
   */
  clear(keep?: readonly string[]): void;
}

export function memoryStorage(): KeyValueStorage {
  const map = new Map<string, string>();
  return {
    persistent: false,
    getString: (key) => map.get(key),
    set: (key, value) => void map.set(key, value),
    remove: (key) => void map.delete(key),
    keys: () => [...map.keys()],
    clear: (keep = []) => map.forEach((_, key) => void (keep.includes(key) || map.delete(key))),
  };
}

/** A page of a phone's memory, the largest there is (iPhones, and Android from 15 on). */
const BLANK = ' '.repeat(16_384);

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
    clear: (keep = []) => {
      const blank = () => {
        try {
          mmkv.set('-', BLANK);
          return true;
        } catch {
          return false;
        }
      };
      const kept = keep.map((key) => [key, mmkv.getString(key)] as const).filter(([, value]) => value !== undefined);
      // The phone has no room for that. Then it is only forgotten, which needs none, and the old words go the next time this is asked.
      // What stays isn't touched: it might not fit again
      if (!blank()) {
        if (!kept.length) mmkv.clearAll();
        else for (const key of mmkv.getAllKeys()) if (!keep.includes(key)) mmkv.remove(key);
        return;
      }
      // Emptying cuts the file down to one page and calls that page empty, with what it held still in it. So it is written over once
      mmkv.clearAll();
      blank();
      mmkv.clearAll();
      for (const [key, value] of kept) mmkv.set(key, value!);
    },
  };
}
