import { authApi } from '@/api/auth';
import { __setAdapterForTests, request, setSessionExpiredHandler } from '@/api/client';
import type { ApiError } from '@/api/errors';
import { rhythmApi } from '@/api/rhythm';
import { trackingSummaryApi } from '@/api/tracking-summary';
import { usersApi } from '@/api/users';
import { addDays } from '@/features/rhythm/dates';
import { dayRows } from '@/features/rhythm/dayDetail';
import { resolveRange } from '@/features/rhythm/ranges';
import { buildReport, lookCloser } from '@/features/rhythm/reports';
import { tokenStore } from '@/services/tokens';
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

/** The shared node adapter drops `params`; Rhythm reads by date range. */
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

const stamp = Date.now();
const email = `e2e.rhythm.${stamp}@example.com`;
const password = 'Quiet-dawn24';
// The days logs land on: two days back and yesterday, inside what the API takes in every zone
const today = new Date().toISOString().slice(0, 10);
const d1 = addDays(today, -2);
const d2 = addDays(today, -1);

const named = <T extends { name: string }>(items: T[], name: string) => {
  const found = items.find((i) => i.name === name);
  if (!found) throw new Error(`no ${name}`);
  return found;
};

beforeAll(async () => {
  __setAdapterForTests(adapter);
  setSessionExpiredHandler(null);
  await authApi.register(email, password);
  const res = await authApi.verifyEmail(email, latestOtp(email, 'EMAIL_VERIFICATION'));
  await tokenStore.set(res.tokens);
  await usersApi.onboard({ displayName: 'Rhythm tester', age: 30, city: 'Pune', country: 'India', latitude: 18.52, longitude: 73.86 });
});

describe('Rhythm against the real API (GET /tracking/summary/insights)', () => {
  it('a new account: nothing counted, every list empty', async () => {
    const data = await rhythmApi.insights(addDays(today, -30), today);
    expect(data).toMatchObject({ startDate: addDays(today, -30), endDate: today, days: [], tasks: { done: 0 }, intentions: [] });
    expect(lookCloser(data, true).every((r) => r.subtitle === undefined)).toBe(true);
  });

  it('counts what was logged: never a prayer not prayed, Jumu’ah as Dhuhr, tasks once done', async () => {
    const statuses = await request('GET /reference/prayer-statuses');
    const places = await request('GET /customization/prayer-locations');
    const status = (name: string) => named(statuses, name).id;
    const masjid = named(places, 'Masjid').id;

    await request('POST /tracking/prayers/daily', { body: { prayerName: 'FAJR', prayerStatusId: status('PRAYED_ON_TIME'), prayerLocationId: masjid, khushuRating: 4, date: d1 } });
    await request('POST /tracking/prayers/daily', { body: { prayerName: 'ASR', prayerStatusId: status('PRAYED_LATE'), date: d1 } });
    await request('POST /tracking/prayers/daily', { body: { prayerName: 'ISHA', prayerStatusId: status('MISSED'), date: d1 } });
    await request('POST /tracking/prayers/daily', { body: { prayerName: 'MAGHRIB', prayerStatusId: status('QADA'), date: d2 } });

    const dhikr = named(await request('GET /customization/dhikr-types'), 'Istighfar');
    await request('POST /tracking/dhikr', { body: { dhikrTypeId: dhikr.id, count: 100, date: d1 } });
    await request('POST /tracking/dhikr', { body: { dhikrTypeId: dhikr.id, count: 33, date: d2 } });
    const quranTypes = await request('GET /reference/quran-activity-types');
    await request('POST /tracking/quran', {
      body: { surahName: 'Al-Mulk', surahNumber: 67, quranActivityTypeId: named(quranTypes, 'RECITATION').id, versesCount: 30, date: d2 },
    });
    const fast = named(await request('GET /customization/fasting-types'), 'Monday or Thursday');
    await request('POST /tracking/fasting', { body: { fastingTypeId: fast.id, date: d1 } });
    const giving = named(await request('GET /customization/charity-types'), 'Sadaqah');
    await request('POST /tracking/charity', { body: { charityTypeId: giving.id, date: d2 } });
    const [subject] = await request('GET /customization/islamic-study-subjects');
    const [mode] = await request('GET /customization/study-modes');
    await request('POST /tracking/islamic-study', { body: { subjectId: subject!.id, studyModeId: mode!.id, durationMins: 90, date: d1 } });
    const walking = named(await request('GET /customization/fitness-activities'), 'Walking');
    await request('POST /tracking/fitness', { body: { fitnessActivityId: walking.id, quantity: 40, quantityUnit: 'minutes', date: d1 } });
    const statusesOfTasks = await request('GET /reference/task-statuses');
    await request('POST /tracking/tasks', { body: { title: 'Call home', taskStatusId: named(statusesOfTasks, 'COMPLETED').id, date: d2 } });
    await request('POST /tracking/tasks', { body: { title: 'Read a chapter', taskStatusId: named(statusesOfTasks, 'IN_PROGRESS').id, date: d2 } });

    const data = await rhythmApi.insights(addDays(today, -6), today);
    expect(data.days).toEqual([
      { date: d1, areas: ['prayer', 'dhikr', 'fasting', 'study', 'health'], prayers: 2, quranVerses: 0, tasksDone: 0 },
      { date: d2, areas: ['prayer', 'quran', 'dhikr', 'charity', 'tasks'], prayers: 1, quranVerses: 30, tasksDone: 1 },
    ]);
    expect(data.prayers.logged).toBe(3);
    expect(data.prayers.byStatus.map((s) => s.name).sort()).toEqual(['PRAYED_LATE', 'PRAYED_ON_TIME', 'QADA']);
    expect(data.prayers.byLocation).toEqual([expect.objectContaining({ id: masjid, isDefault: true, count: 1 })]);
    expect(data.dhikr).toMatchObject({ count: 133, days: 2 });
    expect(data.study).toMatchObject({ minutes: 90, sessions: 1 });
    expect(data.health.movement).toMatchObject({ minutes: 40, days: 1 });
    expect(data.tasks).toEqual({ done: 1 });

    // The screens' words for the real answer
    const week = resolveRange({ period: 'week', offset: 0, custom: null }, today);
    const prayer = buildReport('prayer', data, { ...week, start: addDays(today, -6), through: today }, today);
    expect(prayer.stats).toEqual([
      { value: '3', label: 'Prayers logged' },
      { value: '1', label: 'At the masjid' },
    ]);
    expect(prayer.blocks.find((b) => b.title === 'How you prayed them')).toMatchObject({
      items: expect.arrayContaining([{ label: 'Made up', value: 1 }]),
    });
    expect(lookCloser(data, true)[2]!.subtitle).toBe('133 dhikr · 1 fast · 1 act of giving');

    // RH-Day reads the day's lists, and agrees with the square
    const summary = await trackingSummaryApi.day(d1);
    const rows = dayRows(data.days[0], summary, (id) => id === status('MISSED'));
    expect(rows.find((r) => r.area === 'prayer')?.subtitle).toBe('Fajr and Asr · 1 at the masjid');
    expect(rows.find((r) => r.area === 'health')?.subtitle).toBe('Walking 40 min');
  });

  it('an archived skill is listed for its entries, and the report doesn’t link it', async () => {
    const skill = await request('POST /customization/skills', { body: { name: 'Calligraphy' } });
    await request('POST /tracking/skills', { body: { skillId: skill.id, progress: 30, date: d1 } });
    await request('POST /customization/skills/{id}/archive', { path: { id: skill.id } });
    const data = await rhythmApi.insights(addDays(today, -6), today);
    expect(data.skills.find((s) => s.id === skill.id)).toMatchObject({ archived: true, entries: 1 });
    const growth = buildReport('growth', data, { period: 'custom', start: addDays(today, -6), end: today, through: today }, today);
    const moved = growth.blocks.find((b) => b.title === 'How your skills moved');
    expect(moved?.kind === 'list' && moved.rows.find((r) => r.key === skill.id)?.href).toBeUndefined();
  });

  it('keeps to the range, and refuses one it can’t read', async () => {
    const before = await rhythmApi.insights(addDays(today, -30), addDays(today, -3));
    expect(before.days).toEqual([]);
    expect(await fails(rhythmApi.insights(today, addDays(today, -1)))).toMatchObject({ status: 422, code: 'VALIDATION_ERROR' });
    expect(await fails(rhythmApi.insights(addDays(today, -400), today))).toMatchObject({ status: 422 });
    // A whole leap year is one call
    await expect(rhythmApi.insights('2028-01-01', '2028-12-31')).resolves.toMatchObject({ days: [] });
  });
});
