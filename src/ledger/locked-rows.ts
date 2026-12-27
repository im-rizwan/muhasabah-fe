import { utf8 } from '@/vault/bytes';
import { webCipher } from '@/vault/webCipher';
import { SavedInBetween, type Change, type Shelf } from './ledger';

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
(globalThis as any).labSaid?.push(`rows open? ${Math.round(performance.now())}`);
  const db = await done(opening);
(globalThis as any).labSaid?.push(`rows open ${Math.round(performance.now())}`);
  // Another tab that signs out deletes the whole of it
  db.onversionchange = () => db.close();

  const [madeRow, madeName] = await Promise.all([
    crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']),
    crypto.subtle.generateKey({ name: 'HMAC', hash: 'SHA-256' }, false, ['sign']),
  ]);
(globalThis as any).labSaid?.push(`keys made ${Math.round(performance.now())}`);
  // Two tabs opening at once: whichever puts its keys down first, both use those
  const tx = db.transaction('about', 'readwrite');
  const about = tx.objectStore('about');
  let keys = (await done(about.get('keys'))) as { row: CryptoKey; name: CryptoKey } | undefined;
  if (!keys) await done(about.put((keys = { row: madeRow, name: madeName }), 'keys'));
(globalThis as any).labSaid?.push(`keys got ${Math.round(performance.now())}`);
  await finished(tx);
(globalThis as any).labSaid?.push(`keys done ${Math.round(performance.now())}`);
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
      const before = (await done(tx.objectStore('about').get('saves') as IDBRequest<number | undefined>)) ?? 0;
      // Tabs take turns, so this never happens, except when one went on without its turn (inTurn). What another saved is never written over
      if (locks && saves >= 0 && before !== saves) {
        tx.abort();
        throw new SavedInBetween();
      }
      const count = before + 1;
      tx.objectStore('about').put(count, 'saves');
      await finished(tx);
      saves = count;
    },
    alone: locks ? (work) => inTurn(locks, nameOf(userId), work, 10_000) : undefined,
    oneTab: locks ? (work) => inTurn(locks, `${nameOf(userId)}/sending`, work, 30_000) : undefined,
    stale: async () => ((await done(db.transaction('about').objectStore('about').get('saves') as IDBRequest<number | undefined>)) ?? 0) !== saves,
    close: async () => db.close(),
  };
}

/**
 * A page that is being left holds nobody up. Firefox doesn't give the turn of
 * such a page to the next one, so the page lets go of it by itself, and takes no
 * new one unless it is shown again (the browser's Back button can do that).
 */
const page = { left: null as Promise<void> | null, shown: () => {}, letGo: new Set<() => void>() };
export function leavePage(): void {
  page.left ??= new Promise((resolve) => (page.shown = resolve));
  for (const letGo of [...page.letGo]) letGo();
}
export function showPage(): void {
  page.left = null;
  page.shown();
}
if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
  window.addEventListener('pagehide', leavePage);
  window.addEventListener('pageshow', showPage);
}

/** The turns some tab fell asleep in, by the browser's locks, with the last of this tab's own work: they aren't waited for again. */
const asleep = new WeakMap<object, Map<string, Promise<unknown>>>();
/**
 * One tab after the other. A phone's browser can put a tab to sleep in the middle of its turn, so one that
 * waited longer than `patience` goes on, in a second line with others that did. Its place in the first stays,
 * so it learns when the sleeping turn has ended. Two may be at it then: sending only takes more requests
 * (sync.ts never writes over a newer key's rows), and `save` never writes over what another tab saved.
 */
async function inTurn<T>(locks: Pick<LockManager, 'request'>, name: string, work: () => Promise<T>, patience: number): Promise<T> {
  while (page.left) await page.left;
  const turns = asleep.get(locks) ?? new Map<string, Promise<unknown>>();
  asleep.set(locks, turns);
  const goOn = () => inTurn(locks, `${name}+`, work, patience);
  const before = turns.get(name);
  if (before) {
    const mine = before.then(goOn);
    turns.set(name, mine.catch(() => undefined));
    return mine;
  }
  return new Promise<T>((resolve, reject) => {
    let begun = false;
    const waiting = new AbortController();
    const timer = setTimeout(() => {
      begun = true;
      const mine = goOn();
      turns.set(name, mine.catch(() => undefined));
      mine.then(resolve, reject);
    }, patience);
    // Left while it waited: it comes back into the line if the page does
    const leave = () => {
      clearTimeout(timer);
      page.letGo.delete(leave);
      waiting.abort();
      if (begun) turns.delete(name);
      else inTurn(locks, name, work, patience).then(resolve, reject);
    };
    page.letGo.add(leave);
    locks
      .request(name, { signal: waiting.signal }, () => {
        clearTimeout(timer);
        page.letGo.delete(leave);
        if (waiting.signal.aborted) return undefined;
        return new Promise<void>((free) => {
          page.letGo.add(free);
          // The sleeping turn is over. What went on meanwhile ends first, and then all are in this line again
          if (begun) {
            const back = async () => {
              for (let last; last !== turns.get(name); ) await (last = turns.get(name));
              turns.delete(name);
              page.letGo.delete(free);
              free();
            };
            return void back();
          }
          const over = () => {
            page.letGo.delete(free);
            free();
          };
          work().then(
            (value) => (over(), resolve(value)),
            (error: unknown) => (over(), reject(error)),
          );
        });
      })
      .catch((error: unknown) => {
        if (waiting.signal.aborted) return;
        clearTimeout(timer);
        page.letGo.delete(leave);
        if (!begun) reject(error);
      });
  });
}

export async function removeShelf(userId: string, { indexedDB }: Pick<Browser, 'indexedDB'> = browser()): Promise<void> {
  await done(indexedDB.deleteDatabase(nameOf(userId)));
}
