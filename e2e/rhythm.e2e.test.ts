import { __setAdapterForTests, request, setSessionExpiredHandler } from '@/api/client';
import type { ApiError } from '@/api/errors';
import { rhythmApi } from '@/api/rhythm';
import { trackingSummaryApi } from '@/api/tracking-summary';
import { AREAS } from '@/features/rhythm/areas';
import { addDays } from '@/features/rhythm/dates';
import { prayersLine } from '@/features/rhythm/dayDetail';
import { resolveRange } from '@/features/rhythm/ranges';
import { buildReport, areaDetail } from '@/features/rhythm/reports';
import { tokenStore } from '@/services/tokens';
import type { AxiosAdapter } from 'axios';
import { onboardOnce, openAccount, testAccount } from './account';
import { nodeHttpAdapter } from './node-adapter';
import { isProd, itLocal } from './target';

/**
 * Rhythm's range insights against the real API. Locally on a fresh account,
 * logging on the two days before today. Against production (E2E_TARGET=prod,
 * e2e/target.ts) on the long-lived test account: the run logs on two days in a
 * row picked at random from the past year that held nothing before it, and
 * reads only those days, so the counts are this run's alone whatever earlier
 * runs and the other suites left. Either way it clears what it logged when it
 * ends.
 */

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
const { email, password } = testAccount(`e2e.rhythm.${stamp}@example.com`, 'Quiet-dawn24');
const today = new Date().toISOString().slice(0, 10);
// The days logs land on, then the range read. Locally two days back and yesterday,
// inside what the API takes in every zone, read as the week to today. In production
// two empty days in a row picked in beforeAll, read alone.
let d1 = addDays(today, -2);
let d2 = addDays(today, -1);
let from = addDays(today, -6);
let to = today;

/** Production: two days in a row, between 290 and 3 days back (logs go back a year), that hold no log of any kind. */
async function emptyDays(): Promise<[string, string]> {
  for (let tries = 0; tries < 20; tries++) {
    const first = addDays(today, -(4 + Math.floor(Math.random() * 287)));
    const second = addDays(first, 1);
    if ((await trackingSummaryApi.days(first, second)).days.length === 0) return [first, second];
  }
  throw new Error('no two empty days in a row in the past year of the test account');
}

type TrackingList =
  | '/tracking/prayers/daily'
  | '/tracking/dhikr'
  | '/tracking/quran'
  | '/tracking/fasting'
  | '/tracking/charity'
  | '/tracking/islamic-study'
  | '/tracking/fitness'
  | '/tracking/tasks'
  | '/tracking/skills';
/** What this run logged, cleared when it ends, so the shared production test account keeps nothing for the other suites to trip on. */
const logged: { list: TrackingList; id: string }[] = [];
let skillMade: string | null = null;
const kept = <T extends { id: string }>(list: TrackingList, item: T): T => {
  logged.push({ list, id: item.id });
  return item;
};

const named = <T extends { name: string }>(items: T[], name: string) => {
  const found = items.find((i) => i.name === name);
  if (!found) throw new Error(`no ${name}`);
  return found;
};

beforeAll(async () => {
  __setAdapterForTests(adapter);
  setSessionExpiredHandler(null);
  await openAccount(email, password);
  await onboardOnce({ displayName: 'Rhythm tester', age: 30, city: 'Pune', country: 'India', latitude: 18.52, longitude: 73.86 });
  if (isProd) {
    [d1, d2] = await emptyDays();
    [from, to] = [d1, d2];
  }
});

afterAll(async () => {
  const leftover: string[] = [];
  for (const { list, id } of logged.reverse()) {
    await request(`DELETE ${list}/{id}` as `DELETE ${TrackingList}/{id}`, { path: { id } }).catch(() => leftover.push(`${list}/${id}`));
  }
  // Unused once its entry is gone, so it can go too
  if (skillMade) await request('DELETE /customization/skills/{id}', { path: { id: skillMade } }).catch(() => leftover.push(`skill ${skillMade}`));
  if (leftover.length) console.warn(`[e2e] Rhythm couldn't clear what it logged: ${leftover.join(', ')}`);
  await tokenStore.clear();
});

describe('Rhythm against the real API (GET /tracking/summary/insights)', () => {
  itLocal('needs a fresh account')('a new account: nothing counted, every list empty', async () => {
    const data = await rhythmApi.insights(addDays(today, -30), today, today);
    expect(data).toMatchObject({ startDate: addDays(today, -30), endDate: today, days: [], tasks: { done: 0 }, intentions: [] });
    expect(AREAS.every((a) => areaDetail(data, a.area) === undefined)).toBe(true);
  });

  it('counts what was logged: never a prayer not prayed, Jumu’ah as Dhuhr, tasks once done', async () => {
    const statuses = await request('GET /reference/prayer-statuses');
    const places = await request('GET /customization/prayer-locations');
    const status = (name: string) => named(statuses, name).id;
    const masjid = named(places, 'Masjid').id;

    kept('/tracking/prayers/daily', await request('POST /tracking/prayers/daily', { body: { prayerName: 'FAJR', prayerStatusId: status('PRAYED_ON_TIME'), prayerLocationId: masjid, khushuRating: 4, date: d1 } }));
    kept('/tracking/prayers/daily', await request('POST /tracking/prayers/daily', { body: { prayerName: 'ASR', prayerStatusId: status('PRAYED_LATE'), date: d1 } }));
    kept('/tracking/prayers/daily', await request('POST /tracking/prayers/daily', { body: { prayerName: 'ISHA', prayerStatusId: status('MISSED'), date: d1 } }));
    kept('/tracking/prayers/daily', await request('POST /tracking/prayers/daily', { body: { prayerName: 'MAGHRIB', prayerStatusId: status('QADA'), date: d2 } }));

    const dhikr = named(await request('GET /customization/dhikr-types'), 'Istighfar');
    kept('/tracking/dhikr', await request('POST /tracking/dhikr', { body: { dhikrTypeId: dhikr.id, count: 100, date: d1 } }));
    kept('/tracking/dhikr', await request('POST /tracking/dhikr', { body: { dhikrTypeId: dhikr.id, count: 33, date: d2 } }));
    const quranTypes = await request('GET /reference/quran-activity-types');
    kept(
      '/tracking/quran',
      await request('POST /tracking/quran', {
        body: { surahName: 'Al-Mulk', surahNumber: 67, quranActivityTypeId: named(quranTypes, 'RECITATION').id, versesCount: 30, date: d2 },
      })
    );
    const fast = named(await request('GET /customization/fasting-types'), 'Monday or Thursday');
    kept('/tracking/fasting', await request('POST /tracking/fasting', { body: { fastingTypeId: fast.id, date: d1 } }));
    const giving = named(await request('GET /customization/charity-types'), 'Sadaqah');
    kept('/tracking/charity', await request('POST /tracking/charity', { body: { charityTypeId: giving.id, date: d2 } }));
    const [subject] = await request('GET /customization/islamic-study-subjects');
    const [mode] = await request('GET /customization/study-modes');
    kept('/tracking/islamic-study', await request('POST /tracking/islamic-study', { body: { subjectId: subject!.id, studyModeId: mode!.id, durationMins: 90, date: d1 } }));
    const walking = named(await request('GET /customization/fitness-activities'), 'Walking');
    kept('/tracking/fitness', await request('POST /tracking/fitness', { body: { fitnessActivityId: walking.id, quantity: 40, quantityUnit: 'minutes', date: d1 } }));
    const statusesOfTasks = await request('GET /reference/task-statuses');
    kept('/tracking/tasks', await request('POST /tracking/tasks', { body: { title: 'Call home', taskStatusId: named(statusesOfTasks, 'COMPLETED').id, date: d2 } }));
    kept('/tracking/tasks', await request('POST /tracking/tasks', { body: { title: 'Read a chapter', taskStatusId: named(statusesOfTasks, 'IN_PROGRESS').id, date: d2 } }));

    const data = await rhythmApi.insights(from, to, today);
    expect(data.days).toEqual([
      { date: d1, areas: ['prayer', 'dhikr', 'fasting', 'study', 'health'], prayers: 2, quranVerses: 0, tasksDone: 0, routinePlanned: 0, routineKept: 0 },
      { date: d2, areas: ['prayer', 'quran', 'dhikr', 'charity', 'tasks'], prayers: 1, quranVerses: 30, tasksDone: 1, routinePlanned: 0, routineKept: 0 },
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
    const prayer = buildReport('prayer', data, isProd ? { period: 'custom', start: from, end: to, through: to } : { ...week, start: from, through: to }, today);
    expect(prayer.stats).toEqual([
      { value: '3', label: 'Prayers logged' },
      { value: '1', label: 'At the masjid' },
    ]);
    expect(prayer.blocks.find((b) => b.title === 'How you prayed them')).toMatchObject({
      items: expect.arrayContaining([{ label: 'Made up', value: 1 }]),
    });
    expect([areaDetail(data, 'dhikr'), areaDetail(data, 'fasting'), areaDetail(data, 'charity')]).toEqual(['133 counted', '1 fast', '1 act of giving']);

    // A past day reads the day's own lists, and agrees with the square
    const summary = await trackingSummaryApi.day(d1);
    expect(prayersLine(summary, (id) => id === status('MISSED'))).toBe('Fajr and Asr · 1 at the masjid');
  });

  it('an archived skill is listed for its entries, and the report doesn’t link it', async () => {
    // Named for the run: production's test account keeps the skills earlier runs made
    const skill = await request('POST /customization/skills', { body: { name: `Calligraphy ${stamp}` } });
    skillMade = skill.id;
    kept('/tracking/skills', await request('POST /tracking/skills', { body: { skillId: skill.id, progress: 30, date: d1 } }));
    await request('POST /customization/skills/{id}/archive', { path: { id: skill.id } });
    const data = await rhythmApi.insights(from, to, today);
    expect(data.skills.find((s) => s.id === skill.id)).toMatchObject({ archived: true, entries: 1 });
    const growth = buildReport('growth', data, { period: 'custom', start: from, end: to, through: to }, today);
    const moved = growth.blocks.find((b) => b.title === 'How your skills moved');
    expect(moved?.kind === 'list' && moved.rows.find((r) => r.key === skill.id)?.href).toBeUndefined();
  });

  it('keeps to the range, and refuses one it can’t read', async () => {
    const before = await rhythmApi.insights(addDays(d1, -28), addDays(d1, -1), today);
    // Production's test account has earlier days logged: none of this run's is counted
    if (isProd) expect(before.days.every((d) => d.date < d1)).toBe(true);
    else expect(before.days).toEqual([]);
    const after = await rhythmApi.insights(addDays(d2, 1), addDays(d2, 1), today);
    expect(after.days.some((d) => d.date === d1 || d.date === d2)).toBe(false);
    expect(await fails(rhythmApi.insights(today, addDays(today, -1), today))).toMatchObject({ status: 422, code: 'VALIDATION_ERROR' });
    expect(await fails(rhythmApi.insights(addDays(today, -400), today, today))).toMatchObject({ status: 422 });
    // A whole leap year is one call (and holds nothing: no log is dated that far ahead)
    await expect(rhythmApi.insights('2028-01-01', '2028-12-31', today)).resolves.toMatchObject({ startDate: '2028-01-01', endDate: '2028-12-31', days: [] });
  });
});
