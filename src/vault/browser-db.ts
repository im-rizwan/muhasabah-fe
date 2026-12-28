/**
 * What `browser-key-store.ts` and `ledger/locked-rows.ts` share: the browser's
 * IndexedDB, and a page that is being left.
 */

/**
 * A page that is being left holds nobody up. It lets go of what it holds by
 * itself, and takes nothing new unless it is shown again (the browser's Back
 * button can do that):
 * - Firefox doesn't give its turn among the tabs to the next page;
 * - Safari can leave its open transaction as it was, and then every page after
 *   it waits for that one, for good.
 */
export const page = { left: null as Promise<void> | null, shown: () => {}, letGo: new Set<() => void>() };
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

export const done = <T>(request: IDBRequest<T>): Promise<T> =>
  new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('IndexedDB'));
  });

/**
 * One transaction, all of it or nothing. `work` may wait for the transaction's
 * own requests only. Cut off because the page was left, it did nothing, and is
 * done again if the page comes back. Not so with `again` false: then it fails,
 * because meanwhile another page may have written something newer.
 */
export async function transact<T>(db: IDBDatabase, stores: string | string[], mode: IDBTransactionMode, work: (tx: IDBTransaction) => Promise<T>, { again = true } = {}): Promise<T> {
  for (;;) {
    while (page.left) {
      if (!again) throw new Error('The page was left');
      await page.left;
    }
    const tx = db.transaction(stores, mode, { durability: 'strict' });
    const over = new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onerror = tx.onabort = () => reject(tx.error ?? new Error('IndexedDB'));
    });
    over.catch(() => undefined);
    let cut = false;
    const letGo = () => {
      try {
        tx.abort();
        cut = true;
      } catch {
        // Over already, or on its way to the disk without this page's help
      }
    };
    page.letGo.add(letGo);
    try {
      const result = await work(tx);
      // Everything is asked for: from here it ends by itself, even if the page is gone
      tx.commit?.();
      await over;
      return result;
    } catch (error) {
      if (!cut || !again) throw error;
    } finally {
      page.letGo.delete(letGo);
    }
  }
}
