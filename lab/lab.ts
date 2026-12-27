/** For the lab only: signs in, uses the app and says what it has, all with the app's own code. Asked by ?lab=… in the app's address. */
import { Linking } from 'react-native';
import { authApi } from '@/api/auth';
import { request } from '@/api/client';
import { useReminderSettings } from '@/features/reminders/settings';
import { keep } from '@/ledger/here';
import { useAuthStore } from '@/store/auth';
const ask = request as unknown as (route: string, options?: object) => Promise<any>;
const say = (...a: unknown[]) => console.log('[lab]', ...a.map((x) => (typeof x === 'string' ? x : JSON.stringify(x))));
const day = (back: number) => { const d = new Date(Date.now() - back * 86_400_000); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const until = async (ok: () => boolean) => { for (let i = 0; i < 100 && !ok(); i++) await new Promise((r) => setTimeout(r, 200)); };
const login = async () => { await until(() => useAuthStore.getState().status !== 'booting'); await useAuthStore.getState().startSession(await authApi.login('lab@example.org', 'Correct-horse-9')); };
const WHAT: Record<string, () => Promise<void>> = {
  async in() {
    await login();
    await until(() => keep.state.getState().standing === 'open');
    await ask('POST /users/onboarding', { body: { displayName: 'Qzname', age: 35, city: 'Pune', country: 'India', latitude: 18.5273, longitude: 73.8561 } });
    await ask('PUT /prayer-times/config', { body: { calculationMode: 'AUTOMATIC', apiMethod: 'KARACHI', asrMethod: 'HANAFI' } });
    const statuses = await ask('GET /reference/prayer-statuses');
    const prayed = statuses.find((s: { name: string }) => s.name === 'PRAYED_ON_TIME').id;
    for (const back of [0, 1, 2]) for (const prayerName of ['FAJR', 'ZUHR', 'ASR']) await ask('POST /tracking/prayers/daily', { body: { prayerName, prayerStatusId: prayed, date: day(back) } });
    const dhikr = await ask('POST /customization/dhikr-types', { body: { name: 'qzlist' } });
    await ask('POST /tracking/dhikr', { body: { date: day(0), dhikrTypeId: dhikr.id, count: 33, notes: 'qznote' } });
    await ask('POST /routine/items', { body: { kind: 'CUSTOM', name: 'qzhabit', startDate: day(0), unit: 'TIMES', target: 1, days: [0, 1, 2, 3, 4, 5, 6] } });
    await keep.send();
    useReminderSettings.getState().load(useAuthStore.getState().user!.id);
    useReminderSettings.getState().change({ on: true, offered: true });
  },
  login,
  async has() {
    await until(() => useAuthStore.getState().status !== 'booting');
    const { status, user } = useAuthStore.getState();
    const { standing, waiting } = keep.state.getState();
    if (standing !== 'open') return say('HAS', { status, standing });
    const prayers = await ask('GET /tracking/prayers/daily', { query: { limit: 100 } });
    const [types, dhikr, items] = [await ask('GET /customization/dhikr-types'), await ask('GET /tracking/dhikr', { query: { limit: 100 } }), await ask('GET /routine/items')];
    say('HAS', { status, standing, waiting, name: user?.displayName, city: user?.city, prayers: prayers.items.length, days: [...new Set(prayers.items.map((p: { date: string }) => p.date.slice(0, 10)))].length, list: types.some((t: { name: string }) => t.name === 'qzlist'), dhikr: dhikr.items.map((d: { count: number; notes: string }) => [d.count, d.notes]), habit: items.some((i: { name: string }) => i.name === 'qzhabit') });
  },
};
const take = (url: string | null) => {
  const what = /[?&]lab=(\w+)/.exec(url ?? '')?.[1];
  if (!what) return;
  WHAT[what]!().then(() => say('DONE', what), (e: unknown) => say('FAILED', what, String(e), (e as Error)?.stack?.slice(0, 600) ?? ''));
};
void Linking.getInitialURL().then(take);
Linking.addEventListener('url', ({ url }) => take(url));
