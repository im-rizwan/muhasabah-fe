/** For the lab only: signs in, uses the app and says what it has, all with the app's own code. Asked by ?lab=… in the app's address. */
import { Linking } from 'react-native';
import { authApi } from '@/api/auth';
import { request } from '@/api/client';
import { useReminderSettings } from '@/features/reminders/settings';
import { usePauseSettings } from '@/features/pause/settings';
import { closeNote } from '@/features/shared/closed-notes';
import { keep } from '@/ledger/here';
import { useAuthStore } from '@/store/auth';
const ask = request as unknown as (route: string, options?: object) => Promise<any>;
const say = (...a: unknown[]) => console.log('[lab]', ...a.map((x) => (typeof x === 'string' ? x : JSON.stringify(x))));
const day = (back: number) => { const d = new Date(Date.now() - back * 86_400_000); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const until = async (ok: () => boolean) => { for (let i = 0; i < 100 && !ok(); i++) await new Promise((r) => setTimeout(r, 200)); };
const login = async () => { await until(() => useAuthStore.getState().status !== 'booting'); say('AT', useAuthStore.getState().status); const answer = await authApi.login('lab@example.org', 'Correct-horse-9'); say('AT', 'answered'); await useAuthStore.getState().startSession(answer); say('AT', 'started'); };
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
  /** As someone had it in 1.2 and 1.3: a pause and a limit on one app, only a pause on another, only a limit on a third. */
  async pause() {
    await until(() => keep.state.getState().standing === 'open');
    usePauseSettings.getState().load(useAuthStore.getState().user!.id);
    usePauseSettings.getState().change({ on: true, apps: { 'com.android.chrome': 'Chrome', 'com.google.android.youtube': 'YouTube', 'com.google.android.apps.maps': 'Maps' }, limits: { 'com.android.chrome': 15, 'com.google.android.apps.maps': 30 }, noPause: ['com.google.android.apps.maps'], offer: 'words', words: 'qzwords', evening: true } as never);
    await new Promise((r) => setTimeout(r, 1500));
    say('PAUSE', usePauseSettings.getState().settings);
  },
  /** A day as someone has it, with what 1.4.0 can keep and `in` and `more` leave out. */
  async day() {
    await until(() => keep.state.getState().standing === 'open');
    const body = (b: object) => ({ body: b });
    const items = await ask('GET /routine/items'), habit = items.find((i: any) => i.name === 'qzhabit'), quran = items.find((i: any) => i.kind === 'QURAN');
    const done = (await ask('GET /reference/task-statuses')).find((s: any) => s.name === 'COMPLETED').id, high = (await ask('GET /reference/task-priorities'))[0].id;
    const intention = (await ask('POST /customization/intentions', body({ name: 'qzintention' }))).id;
    await ask('POST /tracking/intentions', body({ intentionId: intention, startDate: day(3), date: day(0), notes: 'qzwhy' }));
    await ask('POST /tracking/tasks', body({ title: 'qztask done', taskStatusId: done, date: day(0) }));
    await ask('POST /tracking/tasks', body({ title: 'qztask open', taskPriorityId: high, date: day(0), intentionId: intention }));
    await ask('POST /tracking/quran', body({ surahNumber: 18, quranActivityTypeId: 'RECITATION', versesCount: 10, date: day(1), notes: 'qzread' }));
    const at = (back: number, h: number) => { const d = new Date(Date.now() - back * 86_400_000); d.setHours(h, 0, 0, 0); return d.toISOString(); };
    await ask('POST /tracking/sleep', body({ date: day(0), bedtime: at(1, 22), wakeupTime: at(0, 5), sleepQuality: 4 }));
    const fast = (await ask('GET /customization/fasting-types'))[0].id, give = (await ask('GET /customization/charity-types'))[0].id;
    await ask('POST /tracking/fasting', body({ fastingTypeId: fast, date: day(2) }));
    await ask('POST /tracking/charity', body({ charityTypeId: give, date: day(1), notes: 'qzgave' }));
    const goal = await ask('POST /routine/goals', body({ kind: 'KEEP', title: 'qzgoal', itemIds: [habit.id], target: 25, startDate: day(0), endDate: day(-29) }));
    await ask('PUT /routine/items/{id}/days/{date}', { path: { id: habit.id, date: day(0) }, body: { amount: 1 } });
    await ask('PUT /routine/order', body({ ids: [quran.id, ...items.filter((i: any) => i.id !== quran.id).map((i: any) => i.id)] }));
    const made = await ask('POST /routine/versions', body({ kind: 'TRAVEL', name: 'qzversion' }));
    say('MADE', { goal: !!goal?.id, versions: made.versions?.length });
    closeNote('qznote', day(0));
    useReminderSettings.getState().change({ evening: { on: true, at: '20:15' }, again: 'hour', quiet: { from: '23:00', to: '06:30' }, habits: { [habit.id]: '07:45' } } as never);
    usePauseSettings.getState().load(useAuthStore.getState().user!.id);
    usePauseSettings.getState().change({ on: true, apps: { 'com.android.chrome': 'Chrome' }, limits: { 'com.android.chrome': 45 } } as never);
    await keep.send();
  },
  /** A version that stands in the routine's place since yesterday, as 1.4.0 has it: one habit left out, one smaller, one only in it. */
  async version() {
    await until(() => keep.state.getState().standing === 'open');
    const items = await ask('GET /routine/items'), habit = items.find((i: any) => i.name === 'qzhabit'), quran = items.find((i: any) => i.kind === 'QURAN');
    const made = await ask('POST /routine/versions', { body: { kind: 'TRAVEL', name: 'Travel' } }); const version = made.id ?? made.versions[0].id;
    await ask('POST /routine/switches', { body: { versionId: version, startDate: day(1), endDate: day(-6) } });
    await ask('PUT /routine/versions/{id}/items/{itemId}', { path: { id: version, itemId: habit.id }, body: { from: day(1), as: 'OUT' } });
    await ask('PUT /routine/versions/{id}/items/{itemId}', { path: { id: version, itemId: quran.id }, body: { from: day(1), as: 'OWN', unit: 'PAGES', target: 1, days: [0, 1, 2, 3, 4, 5, 6] } });
    await ask('POST /routine/items', { body: { kind: 'CUSTOM', name: 'qzjourney', startDate: day(0), onlyIn: version, unit: 'TIMES', target: 1, days: [0, 1, 2, 3, 4, 5, 6] } });
    await keep.send();
  },
  /** Everything they have, as the app gives it to its pages. */
  async snap() {
    await until(() => useAuthStore.getState().status !== 'booting');
    await until(() => keep.state.getState().standing !== 'closed' && keep.state.getState().standing !== 'opening' as never);
    await until(() => keep.state.getState().standing === 'open');
    const all: Record<string, unknown> = {};
    const range = { startDate: day(40), endDate: day(0) }, many = { limit: 100 };
    const gets: [string, object?][] = [['GET /users/profile'], ['GET /prayer-times/config'], ['GET /tracking/prayers/daily', many], ['GET /tracking/dhikr', many], ['GET /tracking/quran', many], ['GET /tracking/sleep', many], ['GET /tracking/fasting', many], ['GET /tracking/charity', many], ['GET /tracking/tasks', { ...range, ...many }], ['GET /tracking/intentions', many], ['GET /customization/dhikr-types'], ['GET /own/lists'], ['GET /quran/kept'], ['GET /routine/items'], ['GET /routine/goals'], ['GET /routine/calendar'], ['GET /tracking/summary', { date: day(0) }], ['GET /tracking/summary/days', range], ['GET /tracking/summary/insights', range]];
    for (const [route, query] of gets) all[route] = await ask(route, query ? { query } : {}).catch((e) => `FAILED ${String(e)}`);
    for (const list of (all['GET /own/lists'] as any[]) ?? []) for (const item of list.items) all[`entries ${item.name}`] = await ask('GET /own/items/{itemId}/entries', { path: { itemId: item.id }, query: range }).catch((e) => `FAILED ${String(e)}`);
    const id = useAuthStore.getState().user!.id; useReminderSettings.getState().load(id); usePauseSettings.getState().load(id);
    all.reminders = useReminderSettings.getState().settings; all.pause = usePauseSettings.getState().settings;
    const k = keep.state.getState() as any;
    all.key = { standing: k.standing, hasKey: k.hasKey, codeKept: k.codeKept, codeMark: k.codeMark, mine: k.mine, apart: k.apart ? true : null };
    all.status = useAuthStore.getState().status;
    const text = encodeURIComponent(JSON.stringify(all));
    for (let i = 0; i < text.length; i += 3000) console.log(`[snap]${i / 3000}|${text.slice(i, i + 3000)}|`);
    say('SNAP', Math.ceil(text.length / 3000), 'pieces', k.waiting, 'waiting');
  },
  /** Another phone of theirs without the key, as Rizwan's was: signs in with the password and starts again, then logs. */
  async again() {
    await login();
    await until(() => ['locked', 'open'].includes(keep.state.getState().standing as string));
    say('BEFORE', keep.state.getState().standing);
    await keep.startAgain();
    await until(() => keep.state.getState().standing === 'open');
    const prayed = (await ask('GET /reference/prayer-statuses')).find((s: { name: string }) => s.name === 'PRAYED_ON_TIME').id;
    for (const prayerName of ['FAJR', 'ZUHR']) await ask('POST /tracking/prayers/daily', { body: { prayerName, prayerStatusId: prayed, date: day(0) } });
    await ask('POST /routine/items', { body: { kind: 'CUSTOM', name: 'qznewhabit', startDate: day(0), unit: 'TIMES', target: 1, days: [0, 1, 2, 3, 4, 5, 6] } });
    await keep.send();
  },
  async key() {
    await until(() => keep.state.getState().standing === 'open');
    await keep.come(); await keep.send();
    const k = keep.state.getState() as any;
    say('KEY', { standing: k.standing, apart: k.apart, codeMark: k.codeMark, code: !!k.code, hasKey: k.hasKey, waiting: k.waiting, failed: k.failed });
  },
  async paused() {
    await until(() => keep.state.getState().standing === 'open');
    usePauseSettings.getState().load(useAuthStore.getState().user!.id);
    say('PAUSE', usePauseSettings.getState().settings);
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
void Linking.getInitialURL().then(take);
Linking.addEventListener('url', ({ url }) => take(url));
