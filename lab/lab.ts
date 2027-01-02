/** For the lab only: signs in, uses the app and says what it has, all with the app's own code. Asked by ?lab=… in the app's address. */
import { router } from 'expo-router';
import { Linking, Platform, Settings } from 'react-native';
import { authApi } from '@/api/auth';
import { request } from '@/api/client';
import { useReminderSettings } from '@/features/reminders/settings';
import { keep } from '@/ledger/here';
import { useAuthStore } from '@/store/auth';
const ask = request as unknown as (route: string, options?: object) => Promise<any>;
const say = (...a: unknown[]): void => { const line = a.map((x) => (typeof x === 'string' ? x : JSON.stringify(x))).join(' '); console.log('[lab]', line); if (Platform.OS === 'ios') void fetch('http://localhost:3612/say', { method: 'POST', body: line }).catch(() => undefined); };
const day = (back: number) => { const d = new Date(Date.now() - back * 86_400_000); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const until = async (ok: () => boolean) => { for (let i = 0; i < 100 && !ok(); i++) await new Promise((r) => setTimeout(r, 200)); };
const login = async () => { await until(() => useAuthStore.getState().status !== 'booting'); say('AT', useAuthStore.getState().status); const answer = await authApi.login('lab@example.org', 'Correct-horse-9'); say('AT', 'answered'); await useAuthStore.getState().startSession(answer); say('AT', 'started'); };
const WHAT: Record<string, () => Promise<void>> = {
  async in() {
    await login();
    await WHAT.fill!();
  },
  async fill() {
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
  /** One entry, eight seconds after the start, so that whoever asked can leave right after it. */
  async one() {
    await until(() => keep.state.getState().standing === 'open');
    await new Promise((r) => setTimeout(r, 8000));
    const types = await ask('GET /customization/dhikr-types');
    await ask('POST /tracking/dhikr', { body: { date: day(0), dhikrTypeId: types.find((t: { name: string }) => t.name === 'qzlist').id, count: 7, notes: 'qznote' } });
  },
  /** What only the full build has: a list of their own, a place, a bookmark and a note in the Quran, a habit every few days. */
  async more() {
    await until(() => keep.state.getState().standing === 'open');
    const list = await ask('POST /own/lists', { body: { name: 'qzclinic', icon: 'health' } });
    const put = (body: object) => ask('POST /own/lists/{id}/items', { path: { id: list.id }, body });
    const every = { days: [0, 1, 2, 3, 4, 5, 6] };
    const tablet = await put({ name: 'qztablet', kind: 'DONE', when: every, perDay: 2 });
    const weight = await put({ name: 'qzweight', kind: 'AMOUNT', word: 'kg', when: every });
    await ask('POST /own/entries', { body: { itemId: tablet.id, date: day(0), t: '08:10' } });
    await ask('POST /own/entries', { body: { itemId: weight.id, date: day(1), n: 72.4 } });
    await ask('PUT /quran/place', { body: { surah: 18, verse: 10, date: day(0) } });
    await ask('PUT /quran/marks/{verse}', { path: { verse: '67:13' }, body: { on: true, date: day(0) } });
    await ask('PUT /quran/notes/{verse}', { path: { verse: '67:16' }, body: { text: 'qzverse', date: day(0) } });
    await ask('POST /routine/items', { body: { kind: 'QURAN', name: 'Quran', startDate: day(0), unit: 'PAGES', target: 5, days: [0, 1, 2, 3, 4, 5, 6] } });
    await ask('POST /routine/items', { body: { kind: 'MOVEMENT', name: 'Walk', startDate: day(0), unit: 'TIMES', target: 1, days: [0, 1, 2, 3, 4, 5, 6], perWeek: 3 } });
    useReminderSettings.getState().change({ own: { [tablet.id]: { at: ['08:00', '20:00'], named: true } } } as never);
    await keep.send();
  },
  async has() {
    await until(() => useAuthStore.getState().status !== 'booting');
    const { status, user } = useAuthStore.getState();
    const { standing, waiting } = keep.state.getState();
    if (standing !== 'open') return say('HAS', { status, standing });
    const prayers = await ask('GET /tracking/prayers/daily', { query: { limit: 100 } });
    const [types, dhikr, items] = [await ask('GET /customization/dhikr-types'), await ask('GET /tracking/dhikr', { query: { limit: 100 } }), await ask('GET /routine/items')];
    say('HAS', { status, standing, waiting, name: user?.displayName, city: user?.city, prayers: prayers.items.length, days: [...new Set(prayers.items.map((p: { date: string }) => p.date.slice(0, 10)))].length, list: types.some((t: { name: string }) => t.name === 'qzlist'), dhikr: dhikr.items.map((d: { count: number; notes: string }) => [d.count, d.notes]), habit: items.some((i: { name: string }) => i.name === 'qzhabit') });
    const [lists, kept] = await Promise.all([ask('GET /own/lists').catch(() => null), ask('GET /quran/kept').catch(() => null)]);
    say('AND', { lists: lists?.map((l: any) => [l.name, l.items.map((i: any) => [i.name, i.uses])]), kept: kept && [kept.places.length, kept.marks.length, kept.notes.map((n: any) => n.text)], reminders: useReminderSettings.getState().settings });
  },
};
const take = (url: string | null) => {
  const what = /[?&]lab=(\w+)/.exec(url ?? '')?.[1];
  say('GOT', url ?? 'nothing');
  if (!what) return;
  WHAT[what]!().then(() => say('DONE', what), (e: unknown) => say('FAILED', what, String(e), (e as Error)?.stack?.slice(0, 600) ?? ''));
};
// An iPhone asks before it opens an address, so there it comes with the start: simctl launch booted <id> -lab in -go /today
if (Platform.OS === 'ios') {
  const [what, go] = [String(Settings.get('lab') ?? ''), String(Settings.get('go') ?? '')];
  if (what) take(`?lab=${what}`);
  if (go) setTimeout(() => router.navigate(go as never), 5000);
} else {
  void Linking.getInitialURL().then(take);
  Linking.addEventListener('url', ({ url }) => take(url));
}
