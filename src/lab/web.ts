/* Only on the branch lab-browser, which is never merged: what lab/browser.test.ts asks of the app in a real browser. */
import { authApi } from '@/api/auth';
import { request } from '@/api/client';
import { keep } from '@/ledger/here';
import { useAuthStore } from '@/store/auth';

const intentions = async (): Promise<string[]> => ((await request('GET /customization/intentions' as never)) as { name: string }[]).filter((i) => i.name.startsWith('qz')).map((i) => i.name).sort();
const lab = {
  state: () => ({ ...keep.state.getState(), auth: useAuthStore.getState().status }),
  signIn: async (email: string, password: string) => void (await useAuthStore.getState().startSession(await authApi.login(email, password))),
  begin: async () => {
    const { code } = keep.state.getState();
    return { code, ...(await keep.begin(code!)) };
  },
  onboard: (displayName: string) => request('POST /users/onboarding', { body: { displayName, age: 35, city: 'Pune', country: 'India', latitude: 18.52, longitude: 73.86 } } as never).then(() => true),
  add: (name: string) => request('POST /customization/intentions' as never, { body: { name } } as never).then(() => true),
  names: intentions,
  send: () => keep.send().then(() => lab.state()),
  newCode: async (password: string) => {
    await keep.confirm(password);
    const code = await keep.another('code');
    return { code, ...(await keep.agree(code)) };
  },
  signOut: () => useAuthStore.getState().signOut({ local: true } as never).then(() => true),
  /** Stands still, holding whatever it holds, as a tab the browser gave no time. */
  freezeSelf: (ms: number) => void setTimeout(() => { const end = Date.now() + ms; while (Date.now() < end); }, 50),
  /** Signs in on a computer that others use too. */
  unlockForNow: (code: string) => keep.unlock(code, { forNow: true }),
  /** Puts a readable word in each place, so that the search has something it must find. */
  plant: async (word: string) => {
    const done = <T,>(r: IDBRequest<T>) => new Promise<T>((resolve, reject) => ((r.onsuccess = () => resolve(r.result)), (r.onerror = () => reject(r.error))));
    const opening = indexedDB.open('lab-planted', 1);
    opening.onupgradeneeded = () => void opening.result.createObjectStore('s');
    const db = await done(opening);
    const tx = db.transaction('s', 'readwrite', { durability: 'strict' });
    const bytes = (n: number, t: string) => new TextEncoder().encode('.'.repeat(n) + t);
    const b64 = (n: number, t: string) => btoa(String.fromCharCode(...bytes(n, t)));
    const s = tx.objectStore('s');
    s.put(`${word}-string`, 'string');
    s.put(bytes(3, `${word}-bytes`), 'bytes');
    s.put(new Uint8Array(new Uint16Array(Array.from(`${word}-utf16`, (c) => c.charCodeAt(0))).buffer), 'utf16');
    for (const n of [0, 1, 2, 3]) s.put(b64(n, `${word}-b64-${n}-end`), `b64-${n}`);
    s.put({ deep: [{ [`${word}-name`]: 1 }] }, 'object');
    await new Promise((resolve) => (tx.oncomplete = resolve));
    db.close();
    localStorage.setItem('lab-planted', `${word}-local`);
    sessionStorage.setItem('lab-planted', `${word}-session`);
    await fetch('http://localhost:8123/api/v2/planted', { method: 'POST', body: b64(1, `${word}-sent`) }).catch(() => undefined);
    return true;
  },
  unplant: async () => {
    localStorage.removeItem('lab-planted');
    sessionStorage.removeItem('lab-planted');
    await new Promise((resolve) => (indexedDB.deleteDatabase('lab-planted').onsuccess = resolve));
    return true;
  },
  /** Everything the page can find that this browser keeps, each piece as its own bytes; and every key, with what came of trying to take it out. */
  kept: async () => {
    const pieces: { where: string; bytes: string }[] = [];
    const keys: { where: string; type: string; extractable: boolean; out: string[] }[] = [];
    const base64 = (v: Uint8Array) => {
      let all = '';
      for (const b of v) all += String.fromCharCode(b);
      return btoa(all);
    };
    const look = async (where: string, v: unknown): Promise<void> => {
      if (v instanceof ArrayBuffer) return look(where, new Uint8Array(v));
      if (ArrayBuffer.isView(v)) return void pieces.push({ where, bytes: base64(new Uint8Array(v.buffer, v.byteOffset, v.byteLength)) });
      if (v instanceof CryptoKey) {
        const out: string[] = [];
        for (const way of ['raw', 'jwk'] as const) await crypto.subtle.exportKey(way, v).then(() => out.push(way), () => undefined);
        return void keys.push({ where, type: v.algorithm.name, extractable: v.extractable, out });
      }
      if (v instanceof Blob) return look(where, await v.arrayBuffer());
      if (v && typeof v === 'object') {
        for (const [k, x] of Object.entries(v)) {
          await look(where, k);
          await look(where, x);
        }
        return;
      }
      pieces.push({ where, bytes: base64(new TextEncoder().encode(String(v))) });
    };
    const done = <T,>(r: IDBRequest<T>) => new Promise<T>((resolve, reject) => ((r.onsuccess = () => resolve(r.result)), (r.onerror = () => reject(r.error))));
    const rows: Record<string, number> = {};
    for (const { name } of await indexedDB.databases()) {
      const db = await done(indexedDB.open(name!));
      for (const store of Array.from(db.objectStoreNames)) {
        const s = db.transaction(store).objectStore(store);
        const [ids, values] = await Promise.all([done(s.getAllKeys()), done(s.getAll())]);
        rows[`${name}/${store}`] = ids.length;
        await look(`${name}/${store}`, name);
        await look(`${name}/${store}`, ids);
        await look(`${name}/${store}`, values);
      }
      db.close();
    }
    await look('localStorage', { ...localStorage });
    await look('sessionStorage', { ...sessionStorage });
    await look('cookie', document.cookie);
    const named = typeof caches === 'undefined' ? [] : await caches.keys();
    return { rows, pieces, keys, caches: named, localStorage: Object.keys({ ...localStorage }) };
  },
};
(globalThis as unknown as { lab: typeof lab }).lab = lab;
