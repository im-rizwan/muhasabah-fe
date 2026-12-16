import { authApi } from '@/api/auth';
import { __setAdapterForTests, api, setSessionExpiredHandler } from '@/api/client';
import type { ApiError } from '@/api/errors';
import { prayerTimesApi, usersApi } from '@/api/users';
import { readAll, readList, worshipApi, type ListItem, type OtherPrayerLog, type QuranLog } from '@/api/worship';
import {
  addListItem,
  charityMutations,
  clearDailyPrayer,
  clearDhikr,
  clearOtherPrayer,
  clearQuran,
  fastingMutations,
  logDailyPrayer,
  logDhikr,
  logOtherPrayer,
  logQuran,
  setDailyPrayerStatus,
  updateDhikr,
  updateOtherPrayer,
  updateQuran,
} from '@/features/worship/mutations';
import { orderedActivities } from '@/features/worship/quran';
import { statusIdFor } from '@/features/worship/salah';
import { shiftDay, today } from '@/features/worship/dates';
import { tokenStore } from '@/services/tokens';
import type { OfflineMutationDefinition, OutboxRequest } from '@/sync';
import type { AxiosAdapter } from 'axios';
import { nodeHttpAdapter } from './node-adapter';
import { latestOtp } from './db';

jest.mock('@/constants/config', () => ({
  Config: { apiUrl: process.env.E2E_API_URL ?? 'http://localhost:3001/api/v1', appEnv: 'test', sentryDsn: '' },
}));
jest.mock('@/services/user-agent', () => ({ buildUserAgent: () => 'Muhasabah/1.0 (iPhone; iOS 18)' }));
jest.mock('@/services/secure-storage', () => {
  const store = new Map<string, string>();
  return {
    secureStorage: {
      get: async (k: string) => store.get(k) ?? null,
      set: async (k: string, v: string) => void store.set(k, v),
      remove: async (k: string) => void store.delete(k),
    },
  };
});
jest.mock('@/services/kv-storage', () => {
  const actual = jest.requireActual('@/services/kv-storage');
  return { ...actual, createKeyValueStorage: () => actual.memoryStorage() };
});
jest.mock('expo-font', () => ({ useFonts: () => [true, null], isLoaded: () => true, loadAsync: jest.fn() }));

/**
 * The shared node adapter drops `params` and turns an empty (204) body into null,
 * where axios in the app gives ''. Both matter here: lists are read by date range
 * and with includeArchived, and clears answer 204.
 */
const adapter: AxiosAdapter = async (config) => {
  const query = new URLSearchParams(
    Object.entries((config.params ?? {}) as Record<string, unknown>)
      .filter(([, v]) => v !== undefined && v !== null)
      .map(([k, v]) => [k, String(v)])
  ).toString();
  const res = await nodeHttpAdapter({ ...config, params: undefined, url: query ? `${config.url}?${query}` : config.url });
  return res.data === null ? { ...res, data: '' } : res;
};

const fails = (p: Promise<unknown>) =>
  p.then(
    () => {
      throw new Error('expected a failure');
    },
    (e: ApiError) => e
  );

/** Sends a write exactly as the outbox would: the definition's own request for these variables. */
async function send<V, T = unknown>(def: OfflineMutationDefinition<V, any>, vars: V): Promise<T> {
  return sendRequest<T>(def.request(vars, { clientId: 'e2e' }));
}

function sendRequest<T>(req: OutboxRequest): Promise<T> {
  const path = req.path as never;
  switch (req.method) {
    case 'POST':
      return api.post<T>(path, req.body);
    case 'PUT':
      return api.put<T>(path, req.body);
    case 'PATCH':
      throw new Error('no PATCH here');
    case 'DELETE':
      return api.delete<T>(path);
  }
}

const stamp = Date.now();
const email = `e2e.worship.${stamp}@example.com`;
const password = 'Quiet-dawn24';
const day = today();
const yesterday = shiftDay(day, -1);

beforeAll(async () => {
  __setAdapterForTests(adapter);
  setSessionExpiredHandler(null);
  await authApi.register(email, password);
  const res = await authApi.verifyEmail(email, latestOtp(email, 'EMAIL_VERIFICATION'));
  await tokenStore.set(res.tokens);
  await usersApi.onboard({ displayName: 'Worship tester', age: 30, city: 'Pune', country: 'India', latitude: 18.52, longitude: 73.86 });
  await prayerTimesApi.saveConfig({ calculationMode: 'MANUAL', manualTimes: { fajr: '05:12', zuhr: '12:40', asr: '16:05', maghrib: '18:20', isha: '19:45' } });
});

describe('Worship › Salah against the real API', () => {
  it('logs a daily prayer, changes its status, and a second log of it becomes an update', async () => {
    const statuses = await worshipApi.prayerStatuses();
    const prayed = statusIdFor('prayed', statuses)!;
    const later = statusIdFor('later', statuses)!;
    expect(prayed && later).toBeTruthy();
    const log = await send<Parameters<typeof logDailyPrayer.request>[0], { id: string }>(logDailyPrayer, {
      date: day,
      prayerName: 'FAJR',
      prayerStatusId: prayed,
    });
    await send(setDailyPrayerStatus, { id: log.id, date: day, prayerStatusId: later });
    const daily = await worshipApi.dailyPrayers(day);
    expect(daily.items).toEqual([expect.objectContaining({ id: log.id, prayerName: 'FAJR', prayerStatusId: later })]);

    // The same prayer again: 409, and the conflict handler turns it into a PUT
    const vars = { date: day, prayerName: 'FAJR' as const, prayerStatusId: prayed };
    const error = await fails(send(logDailyPrayer, vars));
    expect(error).toMatchObject({ status: 409, code: 'PRAYER_ALREADY_LOGGED' });
    const fix = await logDailyPrayer.onConflict!(error, { request: logDailyPrayer.request(vars, { clientId: 'e2e' }), vars });
    await sendRequest(fix as OutboxRequest);
    expect((await worshipApi.dailyPrayers(day)).items[0]).toMatchObject({ prayerStatusId: prayed });
    await send(clearDailyPrayer, { id: log.id, date: day });
    expect((await worshipApi.dailyPrayers(day)).items).toEqual([]);
    await expect(worshipApi.prayerTimesToday()).resolves.toMatchObject({ fajr: expect.stringMatching(/^0?5:12/), isha: expect.stringMatching(/^19:45/) });
  });

  it('logs, edits and clears other prayers; a counted type needs rakahs', async () => {
    const types = await worshipApi.otherPrayerTypes();
    expect(types.filter((t) => t.isDefault).map((t) => t.name)).toEqual(expect.arrayContaining(['Sunnah', 'Witr', 'Duha', 'Tahajjud', 'Istikhara']));
    const witr = types.find((t) => t.name === 'Witr')!;
    const base = { date: day, otherPrayerTypeId: witr.id, notes: null, typeName: 'Witr', requiresRakahCount: witr.requiresRakahCount };
    if (witr.requiresRakahCount) {
      expect(await fails(send(logOtherPrayer, { ...base, rakahs: null }))).toMatchObject({ status: 400, code: 'RAKAHS_REQUIRED' });
    }
    const log = await send<typeof base & { rakahs: number }, OtherPrayerLog>(logOtherPrayer, { ...base, rakahs: 1 });
    expect(log.rakahs).toBe(1);
    await send(updateOtherPrayer, { ...base, id: log.id, rakahs: 3, notes: 'After Isha' });
    const listed = await readAll(worshipApi.otherPrayers, { startDate: day, endDate: day });
    expect(listed).toEqual([expect.objectContaining({ id: log.id, rakahs: 3, notes: 'After Isha', otherPrayerType: expect.objectContaining({ name: 'Witr' }) })]);
    await send(clearOtherPrayer, { id: log.id, date: day });
    await expect(readAll(worshipApi.otherPrayers, { startDate: day, endDate: day })).resolves.toEqual([]);
  });

  it('adds a type of prayer, and adding the same name again finds that one', async () => {
    const vars = { list: 'other-prayer-types' as const, name: `Tarawih ${stamp}`, requiresRakahCount: false };
    const added = await send<typeof vars, ListItem>(addListItem, vars);
    expect(added).toMatchObject({ name: vars.name, requiresRakahCount: false, isDefault: false });
    const error = await fails(send(addListItem, { ...vars, name: vars.name.toUpperCase() }));
    expect(error).toMatchObject({ status: 409 });
    await expect(addListItem.onConflict!(error, { request: addListItem.request(vars, { clientId: 'e2e' }), vars: { ...vars, name: vars.name.toUpperCase() } })).resolves.toEqual({
      resolved: true,
      data: expect.objectContaining({ id: added.id }),
    });
  });
});

describe('Worship › Quran against the real API', () => {
  it('reads the surahs and activities the log sheet shows', async () => {
    const surahs = await worshipApi.surahs();
    expect(surahs).toHaveLength(114);
    expect(surahs.find((s) => s.number === 67)).toMatchObject({ name: expect.any(String), arabicName: expect.any(String), meaning: expect.any(String), verseCount: 30, juzStart: 29, juzEnd: 29 });
    const acts = orderedActivities(await worshipApi.quranActivityTypes());
    expect(acts.map((a) => a.name).sort()).toEqual(['LISTENING', 'MEMORIZATION', 'RECITATION', 'REVISION', 'TAFSIR', 'TRANSLATION']);
    expect(acts[0].name).toBe('RECITATION');
  });

  it('logs, moves to another day, and clears a reading; refuses more verses than the surah has', async () => {
    const acts = orderedActivities(await worshipApi.quranActivityTypes());
    const vars = { date: day, surahNumber: 18, surahName: 'ignored', quranActivityTypeId: acts[0].id, versesCount: 10, juzzNumber: 15 };
    const log = await send<typeof vars, QuranLog>(logQuran, vars);
    expect(log).toMatchObject({ surahNumber: 18, surahName: 'Al-Kahf', versesCount: 10, juzzNumber: 15 });
    expect(await fails(send(logQuran, { ...vars, surahNumber: 67, versesCount: 40, juzzNumber: null }))).toMatchObject({ status: 422, code: 'VERSES_EXCEED_SURAH' });
    expect(await fails(send(logQuran, { ...vars, juzzNumber: 2 }))).toMatchObject({ status: 422, code: 'JUZ_NOT_IN_SURAH' });
    await send(updateQuran, { ...vars, id: log.id, date: yesterday, prevDate: day, versesCount: 20, juzzNumber: null });
    const moved = await readAll(worshipApi.quranLogs, { startDate: yesterday, endDate: yesterday });
    expect(moved).toEqual([expect.objectContaining({ id: log.id, versesCount: 20, juzzNumber: null })]);
    await send(clearQuran, { id: log.id, date: yesterday });
    await expect(readAll(worshipApi.quranLogs, { startDate: yesterday, endDate: day })).resolves.toEqual([]);
  });
});

describe('Worship › Dhikr against the real API', () => {
  it('reads the dhikr with their Arabic, logs counts, moves and clears them; caps the count', async () => {
    const types = await worshipApi.dhikrTypes();
    const builtIn = types.filter((t) => t.isDefault);
    expect(builtIn.length).toBeGreaterThan(0);
    expect(builtIn.every((t) => typeof t.arabicText === 'string' && t.arabicText.length > 0)).toBe(true);
    const t = builtIn[0];
    const vars = { date: day, dhikrTypeId: t.id, typeName: t.name, count: 33 };
    const log = await send<typeof vars, { id: string }>(logDhikr, vars);
    await send(logDhikr, { ...vars, count: 100 });
    expect(await fails(send(logDhikr, { ...vars, count: 100_001 }))).toMatchObject({ status: 422 });
    const todays = await readAll(worshipApi.dhikrLogs, { startDate: day, endDate: day });
    expect(todays.map((l) => l.count).sort((a, b) => a - b)).toEqual([33, 100]);
    await send(updateDhikr, { ...vars, id: log.id, count: 21, date: yesterday, prevDate: day });
    await expect(readAll(worshipApi.dhikrLogs, { startDate: yesterday, endDate: yesterday })).resolves.toEqual([expect.objectContaining({ id: log.id, count: 21 })]);
    await send(clearDhikr, { id: log.id, date: yesterday });
    await expect(readAll(worshipApi.dhikrLogs, { startDate: yesterday, endDate: yesterday })).resolves.toEqual([]);
  });

  it('adds a dhikr of their own, with no Arabic', async () => {
    const added = await send<{ list: 'dhikr-types'; name: string }, ListItem & { arabicText: string | null }>(addListItem, { list: 'dhikr-types', name: `Hasbunallah ${stamp}` });
    expect(added).toMatchObject({ isDefault: false, arabicText: null });
    expect((await worshipApi.dhikrTypes()).some((t) => t.id === added.id)).toBe(true);
  });
});

describe('Worship › Fasts and Giving against the real API', () => {
  it('logs two fasts on one day (allowed), counts them, edits and clears one', async () => {
    const types = await worshipApi.fastingTypes();
    const [a, b] = types;
    const first = await send<Parameters<typeof fastingMutations.create.request>[0], { id: string }>(fastingMutations.create, {
      date: day,
      typeId: a.id,
      typeName: a.name,
      notes: null,
    });
    await send(fastingMutations.create, { date: day, typeId: b.id, typeName: b.name, notes: 'Second' });
    await expect(readAll(worshipApi.fastingLogs, { startDate: day, endDate: day })).resolves.toHaveLength(2);
    expect((await worshipApi.fastingLogs({ startDate: day, endDate: day, page: 1, limit: 1 })).total).toBe(2);
    await send(fastingMutations.update, { id: first.id, date: yesterday, prevDate: day, typeId: b.id, typeName: b.name, notes: 'Moved' });
    await expect(readAll(worshipApi.fastingLogs, { startDate: yesterday, endDate: yesterday })).resolves.toEqual([
      expect.objectContaining({ id: first.id, fastingTypeId: b.id, notes: 'Moved' }),
    ]);
    await send(fastingMutations.clear, { id: first.id, date: yesterday });
    await expect(readAll(worshipApi.fastingLogs, { startDate: yesterday, endDate: yesterday })).resolves.toEqual([]);
    // Older than a year: refused
    const old = await fails(send(fastingMutations.create, { date: shiftDay(day, -400), typeId: a.id, typeName: a.name, notes: null }));
    expect([400, 422]).toContain(old.status);
  });

  it('logs giving with no amount, edits and clears it', async () => {
    const types = await worshipApi.charityTypes();
    const log = await send<Parameters<typeof charityMutations.create.request>[0], { id: string }>(charityMutations.create, {
      date: day,
      typeId: types[0].id,
      typeName: types[0].name,
      notes: 'For a neighbour',
    });
    await send(charityMutations.update, { id: log.id, date: day, typeId: types[1].id, typeName: types[1].name, notes: null });
    await expect(readAll(worshipApi.charityLogs, { startDate: day, endDate: day })).resolves.toEqual([
      expect.objectContaining({ id: log.id, charityTypeId: types[1].id, notes: null }),
    ]);
    await send(charityMutations.clear, { id: log.id, date: day });
    expect((await worshipApi.charityLogs({ startDate: day, endDate: day, page: 1, limit: 1 })).total).toBe(0);
  });

  it('adds a fasting type, archives it once used, and adding it again brings it back', async () => {
    const name = `Dawud ${stamp}`;
    const added = await send<{ list: 'fasting-types'; name: string }, ListItem>(addListItem, { list: 'fasting-types', name });
    const log = await send<Parameters<typeof fastingMutations.create.request>[0], { id: string }>(fastingMutations.create, {
      date: day,
      typeId: added.id,
      typeName: name,
      notes: null,
    });
    await api.post(`/customization/fasting-types/${added.id}/archive` as never);
    expect((await worshipApi.fastingTypes()).some((t) => t.id === added.id)).toBe(false);
    expect((await readList('fasting-types', true)).find((t) => t.id === added.id)?.archivedAt).toBeTruthy();
    // The log keeps its type
    expect((await readAll(worshipApi.fastingLogs, { startDate: day, endDate: day })).find((l) => l.id === log.id)?.fastingType).toMatchObject({ name });
    const vars = { list: 'fasting-types' as const, name };
    const error = await fails(send(addListItem, vars));
    const fix = await addListItem.onConflict!(error, { request: addListItem.request(vars, { clientId: 'e2e' }), vars });
    expect(fix).toEqual({ method: 'POST', path: `/customization/fasting-types/${added.id}/unarchive` });
    await sendRequest(fix as OutboxRequest);
    expect((await worshipApi.fastingTypes()).some((t) => t.id === added.id)).toBe(true);
  });
});
