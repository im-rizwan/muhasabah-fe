import type { KeyValueStorage } from './kv-storage';

export type { KeyValueStorage };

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

/**
 * In a browser only for as long as the page is open: `localStorage` is
 * readable to anyone with the browser's files, and everything here says
 * something about a person's day. Their records have their own, locked place
 * (ledger/locked-rows.ts). What earlier versions left there is removed.
 */
export function createKeyValueStorage(id: string): KeyValueStorage {
  try {
    const { localStorage } = globalThis;
    for (const key of Object.keys(localStorage)) if (key.startsWith(`${id}\\`)) localStorage.removeItem(key);
  } catch {
    // Blocked: then nothing was ever written either
  }
  return memoryStorage();
}
