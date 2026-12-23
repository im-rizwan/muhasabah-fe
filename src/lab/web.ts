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
  /** Everything the page can find that this browser keeps, bytes as Latin-1. */
  kept: async () => {
    const seen = (v: unknown): unknown => {
      if (v instanceof ArrayBuffer) return seen(new Uint8Array(v));
      if (ArrayBuffer.isView(v)) return Array.from(new Uint8Array(v.buffer, v.byteOffset, v.byteLength), (b) => String.fromCharCode(b)).join('');
      if (typeof CryptoKey !== 'undefined' && v instanceof CryptoKey) return { cryptoKey: v.type, extractable: v.extractable };
      if (Array.isArray(v)) return v.map(seen);
      if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, seen(x)]));
      return v;
    };
    const done = <T,>(r: IDBRequest<T>) => new Promise<T>((resolve, reject) => ((r.onsuccess = () => resolve(r.result)), (r.onerror = () => reject(r.error))));
    const databases: Record<string, unknown> = {};
    for (const { name } of await indexedDB.databases()) {
      const db = await done(indexedDB.open(name!));
      for (const store of Array.from(db.objectStoreNames)) {
        const s = db.transaction(store).objectStore(store);
        const [keys, values] = await Promise.all([done(s.getAllKeys()), done(s.getAll())]);
        databases[`${name}/${store}`] = { keys: seen(keys), values: seen(values) };
      }
      db.close();
    }
    return { databases, localStorage: { ...localStorage }, sessionStorage: { ...sessionStorage }, cookie: document.cookie, caches: typeof caches === 'undefined' ? [] : await caches.keys() };
  },
};
(globalThis as unknown as { lab: typeof lab }).lab = lab;
