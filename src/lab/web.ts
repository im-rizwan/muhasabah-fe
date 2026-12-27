/* Only on the branch lab-code, which is never merged: what lab/code.test.ts asks of the app in a real browser. */
import { router } from 'expo-router';
import { authApi } from '@/api/auth';
import { request } from '@/api/client';
import { keep } from '@/ledger/here';
import { useAuthStore } from '@/store/auth';

const names = async (): Promise<string[]> => ((await request('GET /customization/intentions' as never)) as { name: string }[]).filter((i) => i.name.startsWith('qz')).map((i) => i.name).sort();
const lab = {
  state: () => {
    const { code, ...rest } = keep.state.getState();
    return { ...rest, hasCode: !!code, auth: useAuthStore.getState().status };
  },
  signIn: async (email: string, password: string) => void (await useAuthStore.getState().startSession(await authApi.login(email, password))),
  onboard: (displayName: string) => request('POST /users/onboarding', { body: { displayName, age: 35, city: 'Pune', country: 'India', latitude: 18.52, longitude: 73.86 } } as never).then((user) => (useAuthStore.getState().setUser(user as never), true)),
  add: (name: string) => request('POST /customization/intentions' as never, { body: { name } } as never).then(() => true),
  names,
  /** Where it stands still: the turns of the tabs, and whether the browser's databases open. */
  why: async () => {
    const opens = async (name: string) => {
      const from = performance.now();
      return Promise.race([
        new Promise<string>((r) => { const o = indexedDB.open(name); o.onsuccess = () => (o.result.close(), r(`${name} opens in ${Math.round(performance.now() - from)} ms`)); o.onerror = () => r(`${name} fails: ${o.error}`); o.onblocked = () => r(`${name} is blocked`); }),
        new Promise<string>((r) => setTimeout(() => r(`${name} does not open`), 4000)),
      ]);
    };
    const all = await Promise.race([indexedDB.databases(), new Promise<null>((r) => setTimeout(() => r(null), 4000))]);
    const locks = await Promise.race([navigator.locks.query(), new Promise<null>((r) => setTimeout(() => r(null), 4000))]);
    const said = (l?: LockInfo[]) => l?.map((i) => `${i.name?.replace(/[0-9a-f-]{36}/, 'ID')} ${i.clientId}`);
    const frame = await Promise.race([new Promise<string>((r) => requestAnimationFrame(() => r('frames come'))), new Promise<string>((r) => setTimeout(() => r('no frames'), 2000))]);
    const asked = performance.getEntriesByType('resource').filter((e) => e.name.includes('/api/')).map((e) => `${e.name.split('/api/')[1]} at ${Math.round(e.startTime)} for ${Math.round(e.duration)}`);
    return { frame, asked, said: (globalThis as unknown as { labSaid: string[] }).labSaid, seen: document.visibilityState, at: location.href, text: document.body.innerText.slice(0, 300), state: lab.state(), reason: useAuthStore.getState().signedOutReason, boot: String(useAuthStore.getState().bootError), held: said(locks?.held), pending: said(locks?.pending), databases: all && (await Promise.all(all.map((d) => opens(d.name!)))), age: Math.round(performance.now()), local: Object.keys({ ...localStorage }) };
  },
  /** Fajr of today, prayed. */
  log: async () => {
    const statuses = (await request('GET /reference/prayer-statuses' as never)) as { id: string; name: string }[];
    const now = new Date(), two = (n: number) => String(n).padStart(2, '0');
    await request('POST /tracking/prayers/daily' as never, { body: { prayerName: 'FAJR', prayerStatusId: statuses.find((s) => s.name === 'PRAYED_ON_TIME')!.id, date: `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}` } } as never);
    return true;
  },
  send: () => keep.send().then(() => lab.state()),
  firstCode: async (password: string) => {
    await keep.confirm(password);
    return keep.firstCode();
  },
  signOut: () => useAuthStore.getState().signOut({ local: true } as never).then(() => true),
  go: (path: string) => (router.replace(path as never), true),
  /** The clock of this tab, as set by lab/code.test.ts. Read when the app starts (lab/clock.ts). */
  days: (n: number) => ((globalThis as unknown as { labDays: number }).labDays = n, sessionStorage.setItem('lab-days', String(n)), true),
  /** Everything this browser keeps, each piece as text or bytes; and whether any key can be taken out. */
  kept: async () => {
    const pieces: { where: string; bytes: string }[] = [];
    const keys: boolean[] = [];
    const base64 = (v: Uint8Array) => {
      let all = '';
      for (const b of v) all += String.fromCharCode(b);
      return btoa(all);
    };
    const look = async (where: string, v: unknown): Promise<void> => {
      if (v instanceof ArrayBuffer) return look(where, new Uint8Array(v));
      if (ArrayBuffer.isView(v)) return void pieces.push({ where, bytes: base64(new Uint8Array(v.buffer, v.byteOffset, v.byteLength)) });
      if (v instanceof CryptoKey) return void keys.push(v.extractable);
      if (v && typeof v === 'object') {
        for (const [k, x] of Object.entries(v)) await look(where, k), await look(where, x);
        return;
      }
      pieces.push({ where, bytes: base64(new TextEncoder().encode(String(v))) });
    };
    const done = <T,>(r: IDBRequest<T>) => new Promise<T>((resolve, reject) => ((r.onsuccess = () => resolve(r.result)), (r.onerror = () => reject(r.error))));
    for (const { name } of await indexedDB.databases()) {
      const db = await done(indexedDB.open(name!));
      for (const store of Array.from(db.objectStoreNames)) {
        const s = db.transaction(store).objectStore(store);
        const [ids, values] = await Promise.all([done(s.getAllKeys()), done(s.getAll())]);
        await look(`${name}/${store}`, ids);
        await look(`${name}/${store}`, values);
      }
      db.close();
    }
    await look('localStorage', { ...localStorage });
    await look('sessionStorage', { ...sessionStorage });
    await look('cookie', document.cookie);
    return { pieces, keys };
  },
};
(globalThis as unknown as { lab: typeof lab }).lab = lab;
