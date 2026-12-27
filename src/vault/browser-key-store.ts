import { fromUtf8, utf8 } from './bytes';
import type { Held, KeyStore, Next } from './held';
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
/** What there is of a vault besides its two keys goes in the note; the pairs are in the order of `pairsOf`. */
interface Row {
  pairs: Pair[];
  /** Locks the note. */
  lock: CryptoKey;
  nonce: Uint8Array;
  note: Uint8Array;
}
/** Takes the keys out of what is remembered and leaves their place in the list instead. */
function apart(held: Held<CryptoKey>): { pairs: Pair[]; note: unknown } {
  const pairs: Pair[] = [];
  const put = ({ records, ids }: Pair) => pairs.push({ records, ids }) - 1;
  const of = ({ records, ids, before, next, old, account, ...rest }: Held<CryptoKey>): object => {
    if (account) throw new Error('A browser never keeps the account key');
    return { ...rest, pair: put({ records, ids }), ...(before ? { before: Object.fromEntries(Object.entries(before).map(([number, pair]) => [number, put(pair)])) } : null), ...(next ? { next: { ...next, held: of(next.held) } } : null), ...(old ? { old: of(old) } : null) };
  };
  const note = of(held);
  return { pairs, note };
}
type Note = Omit<Held<CryptoKey>, 'records' | 'ids' | 'before' | 'next' | 'old'> & { pair: number; before?: Record<number, number>; next?: Omit<Next, 'held'> & { held: Note }; old?: Note };
const together = (pairs: Pair[], { pair, before, next, old, ...rest }: Note): Held<CryptoKey> => ({
  ...rest,
  ...pairs[pair]!,
  ...(before ? { before: Object.fromEntries(Object.entries(before).map(([number, at]) => [number, pairs[at]!])) } : null),
  ...(next ? { next: { ...next, held: together(pairs, next.held) } } : null),
  ...(old ? { old: together(pairs, old) } : null),
});
const nameOf = (userId: string) => `muhasabah-key-${userId}`;
const TIE = utf8('muhasabah browser key note');

const done = <T>(request: IDBRequest<T>): Promise<T> =>
  new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('IndexedDB'));
  });

export function browserKeyStore(userId: string, { indexedDB, crypto }: { indexedDB: IDBFactory; crypto: Crypto } = globalThis): KeyStore<CryptoKey> {
  const cipher = webCipher(crypto);
  /** Only for "until I close this tab". Otherwise another tab may have saved a newer one, so the browser's own is read each time. */
  let memory: Held<CryptoKey> | null = null;
  const within = async <T>(mode: IDBTransactionMode, work: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> => {
    const opening = indexedDB.open(nameOf(userId), 1);
    opening.onupgradeneeded = () => void opening.result.createObjectStore('key');
(globalThis as any).labSaid?.push(`key db? ${Math.round(performance.now())}`);
    const db = await done(opening);
(globalThis as any).labSaid?.push(`key db ${Math.round(performance.now())}`);
    try {
      const tx = db.transaction('key', mode, { durability: 'strict' });
      const result = await done(work(tx.objectStore('key')));
(globalThis as any).labSaid?.push(`key got ${Math.round(performance.now())}`);
      await new Promise<void>((resolve, reject) => {
        tx.oncomplete = () => resolve();
        tx.onerror = tx.onabort = () => reject(tx.error ?? new Error('IndexedDB'));
        tx.commit?.();
      });
      return result;
(globalThis as any).labSaid?.push(`key out ${Math.round(performance.now())}`);
    } finally {
      db.close();
    }
  };
  const store: KeyStore<CryptoKey> = {
    keepsAccountKey: false,
    forNow: false,
    load: async () => {
      if (store.forNow && memory) return memory;
      const row = (await within('readonly', (s) => s.get('held'))) as Row | undefined;
      if (!row) return null;
      return together(row.pairs, JSON.parse(fromUtf8(await cipher.open(row.lock, row.nonce, row.note, TIE))) as Note);
    },
    save: async (held) => {
      const { pairs, note } = apart(held);
      if (!store.forNow) {
        const lock = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
        const nonce = cipher.random(12);
        const row: Row = { pairs, lock, nonce, note: await cipher.lock(lock, nonce, utf8(JSON.stringify(note)), TIE) };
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
