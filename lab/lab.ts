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
const WHAT: Record<string, () => Promise<void>> = {
  async in() {
    await login();
    await begin();
    const statuses = await ask('GET /reference/prayer-statuses');
    await ask('POST /tracking/prayers/daily', { body: { prayerName: 'FAJR', prayerStatusId: statuses.find((s: { name: string }) => s.name === 'PRAYED_ON_TIME').id, date: today() } });
    await keep.send();
    router.replace('/today');
  },
  login,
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
