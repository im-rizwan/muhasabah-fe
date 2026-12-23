import { fromUtf8, utf8 } from './bytes';
import type { Held, KeyStore } from './held';
import { webCipher } from './webCipher';

/**
 * One account's keys in this browser: the two keys as the browser keeps keys,
 * which a page can use and never read out, and the rest in a locked note. No
 * account key, and nothing that another key could be made from (FORMAT.md).
 *
 * "Only until I close this tab" keeps them in memory and writes nothing.
 */
interface Pair {
  records: CryptoKey;
  ids: CryptoKey;
}
interface Row extends Pair {
  previous?: Pair;
  instead?: Pair;
  /** Locks the note. */
  lock: CryptoKey;
  nonce: Uint8Array;
  note: Uint8Array;
}
const nameOf = (userId: string) => `muhasabah-key-${userId}`;
const TIE = utf8('muhasabah browser key note');

const done = <T>(request: IDBRequest<T>): Promise<T> =>
  new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('IndexedDB'));
  });

export function browserKeyStore(userId: string, { indexedDB, crypto }: { indexedDB: IDBFactory; crypto: Crypto } = globalThis): KeyStore<CryptoKey> {
  const cipher = webCipher(crypto);
  let memory: Held<CryptoKey> | null = null;
  const within = async <T>(mode: IDBTransactionMode, work: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> => {
    const opening = indexedDB.open(nameOf(userId), 1);
    opening.onupgradeneeded = () => void opening.result.createObjectStore('key');
    const db = await done(opening);
    try {
      const tx = db.transaction('key', mode, { durability: 'strict' });
      const result = await done(work(tx.objectStore('key')));
      await new Promise<void>((resolve, reject) => {
        tx.oncomplete = () => resolve();
        tx.onerror = tx.onabort = () => reject(tx.error ?? new Error('IndexedDB'));
        tx.commit?.();
      });
      return result;
    } finally {
      db.close();
    }
  };
  const store: KeyStore<CryptoKey> = {
    keepsAccountKey: false,
    forNow: false,
    load: async () => {
      if (memory) return memory;
      const row = (await within('readonly', (s) => s.get('held'))) as Row | undefined;
      if (!row) return null;
      const note = JSON.parse(fromUtf8(await cipher.open(row.lock, row.nonce, row.note, TIE))) as Omit<Held<CryptoKey>, keyof Pair | 'previous' | 'instead'> & { instead?: Omit<Held<CryptoKey>, keyof Pair> };
      const { instead, ...rest } = note;
      return (memory = { ...rest, records: row.records, ids: row.ids, ...(row.previous ? { previous: row.previous } : null), ...(instead ? { instead: { ...instead, ...row.instead! } } : null) });
    },
    save: async (held) => {
      if (held.account) throw new Error('A browser never keeps the account key');
      if (!store.forNow) {
        const { records, ids, previous, instead, ...rest } = held;
        // Of the one it takes the place of only what is needed to let go of it
        const note = { ...rest, ...(instead ? { instead: { vaultId: instead.vaultId, keyNumber: instead.keyNumber, token: instead.token, recoveryWrap: instead.recoveryWrap } } : null) };
        const lock = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
        const nonce = cipher.random(12);
        const row: Row = { records, ids, ...(previous ? { previous } : null), ...(instead ? { instead: { records: instead.records, ids: instead.ids } } : null), lock, nonce, note: await cipher.lock(lock, nonce, utf8(JSON.stringify(note)), TIE) };
        await within('readwrite', (s) => s.put(row, 'held'));
      }
      memory = held;
    },
    clear: async () => {
      memory = null;
      await done(indexedDB.deleteDatabase(nameOf(userId)));
    },
  };
  return store;
}
