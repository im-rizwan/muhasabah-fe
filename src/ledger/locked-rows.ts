import { utf8 } from '@/vault/bytes';
import { webCipher } from '@/vault/webCipher';
import type { Change, Shelf } from './ledger';

/**
 * Rows in the browser's IndexedDB. Each is locked, its name too, with keys the
 * browser made, which a page can use but never read out: a harmful page can't
 * take them along. It's no protection against someone who has the computer or
 * a copy of its disk, because the browser keeps those keys there too. A page
 * that is open can read the rows, as it has to.
 *
 * A browser may clear all this by itself (Safari after seven days without a
 * visit), so nothing here is ever the only copy: `keep.ts` sends it on before
 * it says "saved".
 *
 * The app can be open in several tabs. They take turns, and one whose rows
 * were changed by another reads them again first.
 */
interface Row {
  id: string;
  nonce: Uint8Array;
  box: Uint8Array;
}
const nameOf = (userId: string) => `muhasabah-${userId}`;

const done = <T>(request: IDBRequest<T>): Promise<T> =>
  new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('IndexedDB'));
  });
const finished = (tx: IDBTransaction): Promise<void> =>
  new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = tx.onabort = () => reject(tx.error ?? new Error('IndexedDB'));
  });

export interface Browser {
  indexedDB: IDBFactory;
  crypto: Crypto;
  /** Missing in Safari before 15.4: tabs then don't take turns. */
  locks?: Pick<LockManager, 'request'>;
}
const browser = (): Browser => ({ indexedDB: globalThis.indexedDB, crypto: globalThis.crypto, locks: globalThis.navigator?.locks });

export async function openShelf(userId: string, { indexedDB, crypto, locks }: Browser = browser()): Promise<Shelf & { close(): Promise<void> }> {
  const opening = indexedDB.open(nameOf(userId), 1);
  opening.onupgradeneeded = () => {
    opening.result.createObjectStore('rows', { keyPath: 'id' });
    opening.result.createObjectStore('about');
  };
  const db = await done(opening);
  // Another tab that signs out deletes the whole of it
  db.onversionchange = () => db.close();

  const [madeRow, madeName] = await Promise.all([
    crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']),
    crypto.subtle.generateKey({ name: 'HMAC', hash: 'SHA-256' }, false, ['sign']),
  ]);
  // Two tabs opening at once: whichever puts its keys down first, both use those
  const tx = db.transaction('about', 'readwrite');
  const about = tx.objectStore('about');
  let keys = (await done(about.get('keys'))) as { row: CryptoKey; name: CryptoKey } | undefined;
  if (!keys) await done(about.put((keys = { row: madeRow, name: madeName }), 'keys'));
  await finished(tx);
  const { row: rowKey, name: nameKey } = keys;

  const cipher = webCipher(crypto);
  const text = new TextDecoder();
  /** Its place says nothing about it, and is the same every time. */
  const placeOf = async (name: string) => [...new Uint8Array(await crypto.subtle.sign('HMAC', nameKey, utf8(name) as BufferSource)).slice(0, 16)].map((b) => b.toString(16).padStart(2, '0')).join('');
  /** How many times the rows had been saved when this tab last read or saved them. */
  let saves = -1;

  return {
    all: async () => {
      const tx = db.transaction(['rows', 'about']);
      const [rows, count] = await Promise.all([done(tx.objectStore('rows').getAll() as IDBRequest<Row[]>), done(tx.objectStore('about').get('saves') as IDBRequest<number | undefined>)]);
      saves = count ?? 0;
      return Promise.all(
        rows.map(async ({ id, nonce, box }) => {
          const [name, json] = JSON.parse(text.decode(await cipher.open(rowKey, nonce, box, utf8(id)))) as [string, string];
          return { name, json };
        }),
      );
    },
    save: async (changes: Change[]) => {
      // Locked before the transaction starts: the browser closes one that waits for anything else
      const rows = await Promise.all(
        changes.map(async ({ name, json }) => {
          const id = await placeOf(name);
          if (json === null) return id;
          const nonce = cipher.random(12);
          return { id, nonce, box: await cipher.lock(rowKey, nonce, utf8(JSON.stringify([name, json])), utf8(id)) };
        }),
      );
      const tx = db.transaction(['rows', 'about'], 'readwrite', { durability: 'strict' });
      const store = tx.objectStore('rows');
      for (const row of rows) {
        if (typeof row === 'string') store.delete(row);
        else store.put(row);
      }
      const count = ((await done(tx.objectStore('about').get('saves') as IDBRequest<number | undefined>)) ?? 0) + 1;
      tx.objectStore('about').put(count, 'saves');
      await finished(tx);
      saves = count;
    },
    alone: locks ? (work) => locks.request(nameOf(userId), work) as ReturnType<typeof work> : undefined,
    oneTab: locks ? (work) => inTurn(locks, `${nameOf(userId)}/sending`, work) : undefined,
    stale: async () => ((await done(db.transaction('about').objectStore('about').get('saves') as IDBRequest<number | undefined>)) ?? 0) !== saves,
    close: async () => db.close(),
  };
}

/** Longer than a slow exchange. A phone's browser can put a tab to sleep in the middle of one, and it would hold the others up for as long. */
const PATIENCE = 30_000;
/** The turns some tab fell asleep in, by the browser's locks, with the last of this tab's own work: they aren't waited for again, and this tab still does one thing at a time. */
const asleep = new WeakMap<object, Map<string, Promise<unknown>>>();
/**
 * One tab after the other. One that waited too long goes on: it only takes more requests then (sync.ts never
 * writes over a newer key's rows). Its place in the line stays, so it learns when the sleeping turn has ended.
 */
function inTurn<T>(locks: Pick<LockManager, 'request'>, name: string, work: () => Promise<T>): Promise<T> {
  const turns = asleep.get(locks) ?? new Map<string, Promise<unknown>>();
  asleep.set(locks, turns);
  const before = turns.get(name);
  if (before) {
    const mine = before.then(work);
    turns.set(name, mine.catch(() => undefined));
    return mine;
  }
  return new Promise<T>((resolve, reject) => {
    let begun = false;
    const goOn = () => {
      begun = true;
      return work().then(resolve, reject);
    };
    const timer = setTimeout(() => {
      turns.set(name, goOn());
    }, PATIENCE);
    locks
      .request(name, async () => {
        clearTimeout(timer);
        if (begun) turns.delete(name);
        else await goOn();
      })
      .catch((error: unknown) => {
        clearTimeout(timer);
        if (!begun) reject(error);
      });
  });
}

export async function removeShelf(userId: string, { indexedDB }: Pick<Browser, 'indexedDB'> = browser()): Promise<void> {
  await done(indexedDB.deleteDatabase(nameOf(userId)));
}
