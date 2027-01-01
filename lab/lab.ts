/** For the lab only: signs in, logs something and signs out, with the app's own code. Asked by ?lab=… in the app's address. */
import { Linking } from 'react-native';
import { router } from 'expo-router';
import { authApi } from '@/api/auth';
import { request } from '@/api/client';
import { homeHref } from '@/features/key/home';
import { keep } from '@/ledger/here';
import { useAuthStore } from '@/store/auth';
const ask = request as unknown as (route: string, options?: object) => Promise<any>;
const say = (...a: unknown[]) => console.log('[lab]', ...a.map((x) => (typeof x === 'string' ? x : JSON.stringify(x))));
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const until = async (ok: () => boolean) => { for (let i = 0; i < 100 && !ok(); i++) await new Promise((r) => setTimeout(r, 200)); };
const settled = () => until(() => useAuthStore.getState().status !== 'booting');
const login = async () => { await settled(); await useAuthStore.getState().startSession(await authApi.login('lab@example.org', 'Correct-horse-9')); await until(() => !['closed', 'asking'].includes(keep.state.getState().standing)); router.replace(homeHref()); };
const begin = async () => {
  await ask('POST /users/onboarding', { body: { displayName: 'Qzname', age: 35, city: 'Pune', country: 'India', latitude: 18.5273, longitude: 73.8561 } });
  await ask('PUT /prayer-times/config', { body: { calculationMode: 'AUTOMATIC', apiMethod: 'KARACHI', asrMethod: 'HANAFI' } });
  const me = await ask('GET /users/profile').catch(() => null);
  if (me) useAuthStore.getState().setUser(me);
};
const go = async (path: string) => { await settled(); router.replace(path as never); };
/** A code this person has written down, which the second device then asks for. */
const code = async () => { await keep.confirm('Correct-horse-9'); await keep.firstCode(); await fetch(`http://localhost:3611/code?${keep.state.getState().code}`); await keep.codeSaved(); await keep.send(); };
const WHAT: Record<string, () => Promise<void>> = {
  async in() {
    await login();
    await begin();
    const statuses = await ask('GET /reference/prayer-statuses');
    await ask('POST /tracking/prayers/daily', { body: { prayerName: 'FAJR', prayerStatusId: statuses.find((s: { name: string }) => s.name === 'PRAYED_ON_TIME').id, date: today() } });
    await code();
    router.replace('/today');
  },
  login,
  /** A second device: signed in, and opened with the code. */
  async join() {
    await login();
    const { code: typed } = (await (await fetch('http://localhost:3611/code')).json()) as { code: string };
    say('opens', (await keep.unlock(typed, { forNow: false })).ok);
    await until(() => keep.state.getState().standing === 'open');
    await keep.send();
    router.replace('/today');
  },
  async send() { await settled(); await keep.send(); },
  add: () => go('/plan/start'),
  /** For the browser, which can't remind: a phone that does. */
  async phone() { await settled(); await ask('PUT /reminders', { body: { how: { level: 'steady' }, phone: { id: 'lab-phone-0001', name: 'Pixel 9', on: true, seen: today() } } }); await keep.send(); router.replace('/today'); },
  today: () => go('/today'),
  reminders: () => go('/settings/reminders'),
  async onboard() { await settled(); await begin(); router.replace('/today'); },
  async out() { await settled(); await useAuthStore.getState().signOut({ losing: true }); router.replace('/sign-in'); },
};
const take = (url: string | null) => {
  const what = /[?&]lab=(\w+)/.exec(url ?? '')?.[1];
  if (!what) return;
  const did = (how: string) => void fetch(`http://localhost:3611/did?${how}-${what}`).catch(() => undefined);
  did('began');
  WHAT[what]!().then(() => (say('DONE', what), did('done')), (e: unknown) => say('FAILED', what, String(e), (e as Error)?.stack?.slice(0, 600) ?? '', did('failed') ?? ''));
};
void Linking.getInitialURL().then(take);
Linking.addEventListener('url', ({ url }) => take(url));
