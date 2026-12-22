import { randomUUID } from 'node:crypto';
import type { AxiosResponse } from 'axios';
import { authApi } from '@/api/auth';
import { __setAdapterForTests, http, refreshTokens, request, setSessionExpiredHandler } from '@/api/client';
import { ApiError, toApiError } from '@/api/errors';
import { growthApi, readAll, type ListItem } from '@/api/growth';
import { healthApi } from '@/api/health';
import { intentionsApi, type Intention, type IntentionHold, type Task } from '@/api/intentions';
import { listsApi, type ListName } from '@/api/lists';
import { prayerTimesApi } from '@/api/prayer-times';
import { responses } from '@/api/responses';
import type { Envelope } from '@/api/types';
import { trackingPrayersApi } from '@/api/tracking-prayers';
import { trackingSummaryApi } from '@/api/tracking-summary';
import { routineApi } from '@/api/routine';
import * as routineWrites from '@/features/routine/mutations';
import { rhythmApi } from '@/api/rhythm';
import { prayerTimesApi as prayerConfigApi, referenceApi, usersApi } from '@/api/users';
import { __checkedRoutesForTests } from '@/api/validation';
import { worshipApi } from '@/api/worship';
import { addGrowthListItem } from '@/features/growth/shared/mutations';
import { fitrahMutations, foodMutations, moveMutations, sleepMutations } from '@/features/growth/health/mutations';
import {
  archiveSkill,
  archiveTopic,
  createSkill,
  createTopic,
  progressMutations,
  removeSkill,
  removeTopic,
  renameSkill,
  studyMutations,
  unarchiveSkill,
  unarchiveTopic,
  updateTopic,
} from '@/features/growth/study/mutations';
import {
  archiveIntention,
  clearHold,
  clearTask,
  createHold,
  createIntention,
  createTask,
  removeIntention,
  renameIntention,
  unarchiveIntention,
  updateHold,
  updateTask,
  type HoldVars,
  type TaskVars,
} from '@/features/growth/intentions/mutations';
import { priorityId, refRow, statusId, statusOf } from '@/features/growth/intentions/logic';
import { addItem, archiveItem, removeItem, renameItem, unarchiveItem } from '@/features/lists/mutations';
import { savePrayerAdjustments, savePrayerConfig } from '@/features/prayer-times/mutations';
import { addPrayerLocation, clearDailyPrayer, logDailyPrayer, updateDailyPrayer } from '@/features/today/mutations';
import {
  addListItem,
  charityMutations,
  clearDhikr,
  clearOtherPrayer,
  clearQuran,
  fastingMutations,
  logDhikr,
  logOtherPrayer,
  logQuran,
  updateDhikr,
  updateOtherPrayer,
  updateQuran,
} from '@/features/worship/mutations';
import { tokenStore } from '@/services/tokens';
import type { OfflineMutationDefinition, OutboxRequest } from '@/sync';
import { openAccount, testAccount } from './account';
import { latestOtp } from './db';
import { nodeHttpAdapter } from './node-adapter';
import { isProd, itLocal } from './target';

/**
 * The API contract, end to end: every route the app calls (and the few more
 * the tests use), each called through the app's own functions (the `*Api`
 * reads and the offline mutations' own requests, sent as the outbox sends
 * them) against the real backend. The client checks every answer against the
 * response contract (src/api/responses.ts) and, in tests, throws on any
 * mismatch; the last test checks that every route in the contract answered
 * here with a success that passed it.
 *
 * Edge cases: a fresh account's nulls and empty lists, optional fields left
 * out, a profile in a time zone ten hours behind UTC, an Idempotency-Key
 * replay, the 422 VALIDATION_ERROR shape, 409 / 403 / 404, and 401 → refresh
 * → retry.
 *
 * Against production (E2E_TARGET=prod, e2e/target.ts) it signs in to the one
 * long-lived test account instead of opening a fresh one, its profile set to
 * the fixtures' Pune (UTC+5:30),
 * logs on a past day picked at random so earlier runs can't collide, and
 * compares lists only by what this run wrote. Steps that need an emailed code
 * are left to e2e/prod-account.e2e.test.ts (run step by step), and changing the
 * account's email or deleting it never runs there; the last test says which
 * routes that leaves out.
 */

jest.mock('@/constants/config', () => ({
  Config: { apiUrl: process.env.E2E_API_URL ?? 'http://localhost:3001/api/v1', appEnv: 'test', sentryDsn: '' },
}));
jest.mock('expo-font', () => ({ useFonts: () => [true, null], isLoaded: () => true, loadAsync: jest.fn() }));
jest.mock('@/services/kv-storage', () => {
  const actual = jest.requireActual('@/services/kv-storage');
  return { ...actual, createKeyValueStorage: () => actual.memoryStorage() };
});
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

const fails = (p: Promise<unknown>): Promise<ApiError> =>
  p.then(
    () => {
      throw new Error('expected a failure');
    },
    (e: unknown) => toApiError(e)
  );

/** Ids of what this run wrote. */
const written = new Set<string>();
/**
 * What this run wrote, of these. Locally the account is this run's alone, so
 * all of them; the production test account also holds what earlier runs and
 * the other suites left.
 */
const mine = <T extends { id: string }>(items: T[]): T[] => (isProd ? items.filter((i) => written.has(i.id)) : items);

/** Sends a write as the sync engine does (src/sync/engine.ts): the same instance, with an Idempotency-Key. */
async function sendRaw<T>(req: OutboxRequest, idempotencyKey: string = randomUUID()): Promise<AxiosResponse<Envelope<T> | null>> {
  try {
    const res = await http.request<Envelope<T> | null>({ method: req.method, url: req.path, data: req.body, headers: { 'Idempotency-Key': idempotencyKey } });
    const id = (res.data?.data as { id?: unknown } | undefined)?.id;
    if (typeof id === 'string') written.add(id);
    return res;
  } catch (error) {
    throw toApiError(error);
  }
}
async function sendRequest<T>(req: OutboxRequest): Promise<T> {
  return (await sendRaw<T>(req)).data?.data as T;
}
/** Sends an offline mutation's own request for these variables. */
function send<V, T = any>(def: OfflineMutationDefinition<V, any>, vars: V): Promise<T> {
  return sendRequest<T>(def.request(vars, { clientId: 'contract' }));
}
/** What the outbox does on a refusal: asks the definition's conflict handler, then sends its fix (or takes its answer). */
async function resolveConflict<V, T = any>(def: OfflineMutationDefinition<V, any>, vars: V, error: ApiError): Promise<T> {
  const fix = await def.onConflict!(error, { request: def.request(vars, { clientId: 'contract' }), vars });
  if (!fix || fix === 'resolved') throw new Error(`no fix for ${error.code}`);
  if ('resolved' in fix) return fix.data as T;
  return sendRequest<T>(fix as OutboxRequest);
}

/** YYYY-MM-DD in a time zone. */
const localDay = (zone: string, at = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(at);
function shiftDay(day: string, by: number): string {
  const d = new Date(`${day}T00:00:00.000Z`);
  d.setUTCDate(d.getUTCDate() + by);
  return d.toISOString().slice(0, 10);
}
/** A log's date as the API gives it: the day at midnight UTC, never shifted by the person's zone. */
const midnight = (day: string) => `${day}T00:00:00.000Z`;

// Locally Honolulu, UTC−10 with no daylight saving: its day differs from UTC's for ten hours of every day.
// Production's test account is set to the fixtures' Pune, UTC+5:30, a zone ahead of UTC.
const ZONE = isProd ? 'Asia/Kolkata' : 'Pacific/Honolulu';
const PLACE = isProd
  ? { city: 'Pune', country: 'India', latitude: 18.52, longitude: 73.86 }
  : { city: 'Honolulu', country: 'United States', latitude: 21.31, longitude: -157.86 };
const stamp = Date.now();
const account = testAccount(`e2e.contract.${stamp}@example.com`, 'Quiet-dawn24');
let email = account.email;
const newEmail = `e2e.contract.moved.${stamp}@example.com`;
let password = account.password ?? '';
/** Production with tokens alone (no password): the steps that need the password are skipped. */
const withPassword = account.password ? it : it.skip;
/** Production: whether the test account was onboarded before this run (then it can't be onboarded again). */
let wasOnboarded = false;
const ctx = { clientId: 'contract' };

/** The person's day (Honolulu), from the server: logs go on the day before, never in the future. */
let today = '';
let day = '';
let dayBefore = '';

beforeAll(() => {
  __setAdapterForTests(nodeHttpAdapter);
  setSessionExpiredHandler(null);
});

describe('Signing up', () => {
  it('GET /health answers its raw shape (no envelope)', async () => {
    await expect(request('GET /health')).resolves.toMatchObject({ status: 'ok' });
  });

  it('GET /health/db answers its raw shape too (Settings › Connection)', async () => {
    await expect(healthApi.data()).resolves.toMatchObject({ status: 'ok', database: 'connected' });
  });

  if (isProd) {
    it('signs in to the test account; asking to resend for a verified address sends nothing', async () => {
      const res = await openAccount(email, account.password);
      email = res.user.email;
      expect(res.user.isEmailVerified).toBe(true);
      await expect(authApi.resendVerification(email)).resolves.toMatchObject({ message: expect.any(String) });
    });
  }

  itLocal('opens a fresh account with a code from the database')('register → resend → 401 EMAIL_NOT_VERIFIED before verifying → verify', async () => {
    const reg = await authApi.register(email, password);
    expect(reg.email).toBe(email);
    await expect(authApi.resendVerification(email)).resolves.toMatchObject({ message: expect.any(String) });
    expect(await fails(authApi.login(email, password))).toMatchObject({ status: 401, code: 'EMAIL_NOT_VERIFIED', fieldErrors: [] });
    const res = await authApi.verifyEmail(email, latestOtp(email, 'EMAIL_VERIFICATION'));
    expect(res.user).toMatchObject({ email, isEmailVerified: true });
    await tokenStore.set(res.tokens);
  });
});

describe('A fresh account: nulls and empty lists', () => {
  it('the profile holds nulls for what was never given', async () => {
    const profile = await usersApi.profile();
    // Production: only the test account's first run sees it fresh
    wasOnboarded = isProd && profile.isOnboarded;
    const sessions = await authApi.sessions();
    if (isProd) expect(sessions).toEqual(expect.arrayContaining([expect.objectContaining({ current: true })]));
    else expect(sessions).toEqual([expect.objectContaining({ current: true })]);
    if (wasOnboarded) return;
    expect(profile).toMatchObject({ email, displayName: null, age: null, city: null, latitude: null, longitude: null, isOnboarded: false });
    await expect(usersApi.onboardingStatus()).resolves.toMatchObject({ isOnboarded: false });
    await expect(authApi.session()).resolves.toMatchObject({ email, isOnboarded: false });
  });

  it('no prayer times yet: 404 with the error envelope', async () => {
    if (wasOnboarded) return; // production, after its first run: the test account has them
    expect(await fails(prayerTimesApi.config())).toMatchObject({ status: 404, code: expect.any(String), message: expect.any(String) });
    expect(await fails(prayerTimesApi.today())).toMatchObject({ status: 404 });
  });

  it(`onboards in ${PLACE.city}, leaving the optional age out; the zone comes from the coordinates`, async () => {
    if (!wasOnboarded) {
      const user = await usersApi.onboard({ displayName: 'Contract', ...PLACE });
      expect(user).toMatchObject({ isOnboarded: true, age: null, timezone: ZONE });
    }
    await expect(usersApi.onboardingStatus()).resolves.toMatchObject({ isOnboarded: true });
    // Production sends the coordinates again, so the zone is Pune's whatever an earlier run left
    const updated = await usersApi.updateProfile(isProd ? { age: 31, ...PLACE } : { age: 31, city: PLACE.city });
    expect(updated).toMatchObject({ age: 31, timezone: ZONE });
    await expect(authApi.session()).resolves.toMatchObject({ email, isOnboarded: true });
  });

  it('every tracking list is empty: items [], total 0', async () => {
    const before = localDay(ZONE);
    const range = { startDate: shiftDay(before, -30), endDate: before, page: 1, limit: 20 };
    // Production: the test account isn't fresh, so its lists are read (and checked against the contract) but not expected empty
    const empty = isProd ? { items: expect.any(Array), total: expect.any(Number), page: 1 } : { items: [], total: 0, page: 1 };
    await expect(trackingPrayersApi.daily(before)).resolves.toMatchObject(isProd ? { items: expect.any(Array) } : { items: [], total: 0 });
    for (const read of [
      worshipApi.otherPrayers,
      worshipApi.quranLogs,
      worshipApi.dhikrLogs,
      worshipApi.fastingLogs,
      worshipApi.charityLogs,
      growthApi.studyLogs,
      growthApi.skillLogs,
      growthApi.sleepLogs,
      growthApi.fitnessLogs,
      growthApi.nutritionLogs,
      growthApi.fitrahLogs,
      intentionsApi.holds,
      intentionsApi.tasks,
    ]) {
      await expect(read(range)).resolves.toMatchObject(empty);
    }
    if (isProd) {
      await growthApi.skills();
      await intentionsApi.intentions(true);
      await expect(trackingSummaryApi.day(before)).resolves.toMatchObject({ date: before });
      await expect(trackingSummaryApi.days(shiftDay(before, -6), before)).resolves.toMatchObject({ days: expect.any(Array) });
      return;
    }
    await expect(growthApi.skills()).resolves.toEqual([]);
    await expect(intentionsApi.intentions(true)).resolves.toEqual([]);
    const summary = await trackingSummaryApi.day(before);
    expect(summary).toMatchObject({ date: before, dailyPrayers: [], quran: [], sleep: [], fitrahPractices: [], tasks: [], intentions: [] });
    const days = await trackingSummaryApi.days(shiftDay(before, -6), before);
    expect(days.days.every((d) => d.total === 0)).toBe(true);
    // Rhythm: nothing counted, every list empty
    const insights = await rhythmApi.insights(shiftDay(before, -6), before, new Date().toISOString().slice(0, 10));
    expect(insights).toMatchObject({ days: [], prayers: { logged: 0, byStatus: [] }, quran: { verses: 0 }, tasks: { done: 0 }, intentions: [] });
  });
});

describe(isProd ? 'Prayer times in a zone ahead of UTC (Pune)' : 'Prayer times in a zone behind UTC', () => {
  it('config (both writers), adjustments, today and refresh', async () => {
    const zoneDay = localDay(ZONE);
    const config = await send(savePrayerConfig, { calculationMode: 'AUTOMATIC', apiMethod: 'ISNA' });
    // Production: times fetched by an earlier run of the test account leave lastFetchedAt set
    expect(config).toMatchObject({ calculationMode: 'AUTOMATIC', apiMethod: 'ISNA', manualFajr: null, ...(wasOnboarded ? {} : { lastFetchedAt: null }) });
    // Onboarding's own writer
    await expect(prayerConfigApi.saveConfig({ calculationMode: 'AUTOMATIC', apiMethod: 'ISNA' })).resolves.toMatchObject({ apiMethod: 'ISNA' });
    const adjustments = { fajrAdjustment: 1, zuhrAdjustment: 0, asrAdjustment: 0, maghribAdjustment: 0, ishaAdjustment: -1 };
    await expect(send(savePrayerAdjustments, { adjustments, calculated: null })).resolves.toMatchObject(adjustments);
    await expect(prayerTimesApi.config()).resolves.toMatchObject({ fajrAdjustment: 1, ishaAdjustment: -1 });

    const times = await prayerTimesApi.today();
    expect(times.timezone).toBe(ZONE);
    // The person's day, not UTC's (allowing for midnight passing during the call)
    expect([zoneDay, localDay(ZONE)]).toContain(times.date);
    today = times.date;
    // Production: a past day picked at random (logs go back a year), so what an earlier run left can't collide
    day = shiftDay(today, isProd ? -(3 + Math.floor(Math.random() * 290)) : -1);
    dayBefore = shiftDay(day, -1);

    const refreshed = await prayerTimesApi.refresh();
    expect(refreshed).toMatchObject({ date: today, timezone: ZONE });
  });
});

describe('Reference lists', () => {
  it('countries, prayer statuses, Quran activities, fitness intensities, surahs, task statuses and priorities', async () => {
    expect((await referenceApi.countries()).length).toBeGreaterThan(100);
    expect((await trackingPrayersApi.statuses()).map((s) => s.name)).toContain('PRAYED_ON_TIME');
    expect((await worshipApi.quranActivityTypes()).length).toBeGreaterThan(0);
    expect((await growthApi.fitnessIntensities()).length).toBeGreaterThan(0);
    const surahs = await worshipApi.surahs();
    expect(surahs).toHaveLength(114);
    expect(surahs[0]).toMatchObject({ number: 1, verseCount: 7 });
    expect((await intentionsApi.taskStatuses()).map((s) => s.name)).toEqual(expect.arrayContaining(['NOT_STARTED', 'IN_PROGRESS', 'COMPLETED']));
    expect((await intentionsApi.taskPriorities()).map((s) => s.name)).toEqual(expect.arrayContaining(['LOW', 'MEDIUM', 'HIGH']));
  });
});

// ── The person's lists ─────────────────────────────────────────────────────────

/**
 * One list, through the app: its log screens' read and add (and the add's
 * conflict handler, which unarchives), and Your lists' own read and writes
 * (src/features/lists), which every list shares.
 */
interface ListCase {
  list: ListName;
  read: (includeArchived?: boolean) => Promise<{ id: string; name: string; isDefault?: boolean; archivedAt?: string | null }[]>;
  add: (name: string) => [OfflineMutationDefinition<any, any>, unknown];
}

const listCases: ListCase[] = [
  { list: 'prayer-locations', read: trackingPrayersApi.locations, add: (name) => [addPrayerLocation, { name }] },
  { list: 'other-prayer-types', read: worshipApi.otherPrayerTypes, add: (name) => [addListItem, { list: 'other-prayer-types', name, requiresRakahCount: true }] },
  { list: 'dhikr-types', read: worshipApi.dhikrTypes, add: (name) => [addListItem, { list: 'dhikr-types', name }] },
  { list: 'fasting-types', read: worshipApi.fastingTypes, add: (name) => [addListItem, { list: 'fasting-types', name }] },
  { list: 'charity-types', read: worshipApi.charityTypes, add: (name) => [addListItem, { list: 'charity-types', name }] },
  { list: 'islamic-study-subjects', read: growthApi.studySubjects, add: (name) => [addGrowthListItem, { list: 'islamic-study-subjects', name }] },
  { list: 'study-modes', read: growthApi.studyModes, add: (name) => [addGrowthListItem, { list: 'study-modes', name }] },
  { list: 'fitness-activities', read: growthApi.fitnessActivities, add: (name) => [addGrowthListItem, { list: 'fitness-activities', name }] },
  { list: 'nutrition-foods', read: growthApi.nutritionFoods, add: (name) => [addGrowthListItem, { list: 'nutrition-foods', name }] },
  { list: 'fitrah-practices', read: growthApi.fitrahPractices, add: (name) => [addGrowthListItem, { list: 'fitrah-practices', name }] },
];

describe('The person’s lists: add, rename, archive, unarchive (via 409), 403 on a built-in, delete', () => {
  it.each(listCases)('$list', async (c) => {
    const { list } = c;
    const defaults = await c.read();
    expect(await listsApi.read(list)).toEqual(defaults);
    const name = `Contract ${stamp}`;
    const [def, vars] = c.add(name);
    const added = await send<unknown, ListItem>(def, vars);
    expect(added).toMatchObject({ name, isDefault: false });
    const renamed = `${name} renamed`;
    await expect(send(renameItem, { list, id: added.id, name: renamed })).resolves.toMatchObject({ id: added.id, name: renamed });

    await expect(send(archiveItem, { list, id: added.id, at: new Date().toISOString() })).resolves.toMatchObject({ id: added.id, archivedAt: expect.any(String) });
    expect((await c.read()).some((i) => i.id === added.id)).toBe(false);
    expect((await listsApi.read(list, true)).find((i) => i.id === added.id)).toMatchObject({ archivedAt: expect.any(String) });

    // Adding the archived name again: 409, and the app's conflict handler unarchives theirs
    const [, againVars] = c.add(renamed.toUpperCase());
    const taken = await fails(send(def, againVars));
    expect(taken).toMatchObject({ status: 409, code: expect.any(String) });
    await expect(resolveConflict(def, againVars, taken)).resolves.toMatchObject({ id: added.id, archivedAt: null });
    // And from Your lists: archived, then brought back
    await send(archiveItem, { list, id: added.id, at: new Date().toISOString() });
    const back = await send(unarchiveItem, { list, item: added });
    expect(back).toMatchObject({ id: added.id, archivedAt: null });

    const builtIn = defaults.find((i) => i.isDefault);
    if (builtIn) {
      expect(await fails(send(archiveItem, { list, id: builtIn.id, at: new Date().toISOString() }))).toMatchObject({ status: 403, code: expect.any(String) });
      expect(await fails(send(renameItem, { list, id: builtIn.id, name: 'Mine' }))).toMatchObject({ status: 403 });
    }

    await expect(send(removeItem, { list, id: added.id })).resolves.toBeUndefined();
    expect((await listsApi.read(list, true)).some((i) => i.id === added.id)).toBe(false);
  });

  it('Your lists’ own add: other prayers keep requiresRakahCount, a taken name is used as it is', async () => {
    const item = await send(addItem, { list: 'other-prayer-types', name: `Tahajjud ${stamp}`, requiresRakahCount: false });
    expect(item).toMatchObject({ requiresRakahCount: false, isDefault: false });
    await expect(send(renameItem, { list: 'other-prayer-types', id: item.id, name: item.name, requiresRakahCount: true })).resolves.toMatchObject({
      requiresRakahCount: true,
    });
    const again = { list: 'other-prayer-types' as const, name: item.name.toLowerCase() };
    const taken = await fails(send(addItem, again));
    await expect(resolveConflict(addItem, again, taken)).resolves.toMatchObject({ id: item.id });
    await send(removeItem, { list: 'other-prayer-types', id: item.id });
  });
});

// ── Logs ───────────────────────────────────────────────────────────────────────

describe('Every log: optional fields left out come back null, dates are the person’s day at midnight UTC', () => {
  const ids: Record<string, string> = {};
  const pick = <T extends { isDefault?: boolean }>(items: T[]) => items.find((i) => i.isDefault) ?? items[0]!;

  it('daily prayers: log, the same prayer again is 409 PRAYER_ALREADY_LOGGED, edit to nulls', async () => {
    const prayed = (await trackingPrayersApi.statuses()).find((s) => s.name === 'PRAYED_ON_TIME')!;
    const vars = { date: day, prayerName: 'FAJR' as const, prayerStatusId: prayed.id, statusName: 'PRAYED_ON_TIME' as const };
    const log = await send(logDailyPrayer, vars);
    expect(log).toMatchObject({ date: midnight(day), prayerLocationId: null, khushuRating: null, notes: null });
    expect(await fails(sendRequest(logDailyPrayer.request(vars, ctx)))).toMatchObject({ status: 409, code: 'PRAYER_ALREADY_LOGGED' });
    const edited = await send(updateDailyPrayer, { date: day, id: log.id, body: { prayerStatusId: prayed.id, khushuRating: 4, notes: 'Calm' } });
    expect(edited).toMatchObject({ khushuRating: 4, notes: 'Calm' });
    const cleared = await send(updateDailyPrayer, { date: day, id: log.id, body: { khushuRating: null, notes: null } });
    expect(cleared).toMatchObject({ khushuRating: null, notes: null });
    await expect(trackingPrayersApi.daily(day)).resolves.toMatchObject({ items: [expect.objectContaining({ id: log.id, date: midnight(day) })], total: 1 });
    ids.dailyPrayers = log.id;
  });

  it('other prayers (rakahs null, on a type of theirs that needs no count)', async () => {
    // Every built-in type needs a rakah count
    const type = await send(addListItem, { list: 'other-prayer-types', name: `Shukr ${stamp}`, requiresRakahCount: false });
    expect(type).toMatchObject({ requiresRakahCount: false });
    const vars = { date: day, otherPrayerTypeId: type.id, rakahs: null, notes: null, typeName: type.name, requiresRakahCount: false };
    const log = await send(logOtherPrayer, vars);
    expect(log).toMatchObject({ date: midnight(day), rakahs: null, notes: null });
    await expect(send(updateOtherPrayer, { ...vars, id: log.id, notes: 'Late' })).resolves.toMatchObject({ notes: 'Late' });
    ids.otherPrayers = log.id;
  });

  it('Quran (juz null, notes left out)', async () => {
    const activity = (await worshipApi.quranActivityTypes())[0]!;
    const vars = { date: day, surahNumber: 1, surahName: 'Al-Fatihah', quranActivityTypeId: activity.id, versesCount: 7, juzzNumber: null };
    const log = await send(logQuran, vars);
    expect(log).toMatchObject({ date: midnight(day), juzzNumber: null, notes: null });
    await expect(send(updateQuran, { ...vars, id: log.id, versesCount: 5, notes: null })).resolves.toMatchObject({ versesCount: 5 });
    ids.quran = log.id;
  });

  it('dhikr', async () => {
    const type = pick(await worshipApi.dhikrTypes());
    const log = await send(logDhikr, { date: day, dhikrTypeId: type.id, typeName: type.name, count: 33 });
    expect(log).toMatchObject({ date: midnight(day), count: 33 });
    await expect(send(updateDhikr, { date: day, id: log.id, dhikrTypeId: type.id, typeName: type.name, count: 34 })).resolves.toMatchObject({ count: 34 });
    ids.dhikr = log.id;
  });

  it('fasting and charity (notes null)', async () => {
    const fast = pick(await worshipApi.fastingTypes());
    const f = await send(fastingMutations.create, { date: day, typeId: fast.id, typeName: fast.name, notes: null });
    expect(f).toMatchObject({ date: midnight(day), notes: null });
    await expect(send(fastingMutations.update, { id: f.id, date: day, typeId: fast.id, typeName: fast.name, notes: 'Monday' })).resolves.toMatchObject({ notes: 'Monday' });
    const gift = pick(await worshipApi.charityTypes());
    const g = await send(charityMutations.create, { date: day, typeId: gift.id, typeName: gift.name, notes: null });
    expect(g).toMatchObject({ date: midnight(day), notes: null });
    await expect(send(charityMutations.update, { id: g.id, date: day, typeId: gift.id, typeName: gift.name, notes: null })).resolves.toMatchObject({ notes: null });
    ids.fasting = f.id;
    ids.charity = g.id;
  });

  it('study', async () => {
    const subject = pick(await growthApi.studySubjects());
    const mode = pick(await growthApi.studyModes());
    const vars = { date: day, notes: null, subjectId: subject.id, subjectName: subject.name, studyModeId: mode.id, studyModeName: mode.name, durationMins: 30 };
    const log = await send(studyMutations.create, vars);
    expect(log).toMatchObject({ date: midnight(day), notes: null, durationMins: 30 });
    await expect(send(studyMutations.update, { ...vars, id: log.id, prevDate: day, durationMins: 45 })).resolves.toMatchObject({ durationMins: 45 });
    ids.islamicStudy = log.id;
  });

  it('sleep (quality null), with an overlapping night refused 409 SLEEP_OVERLAP', async () => {
    // 22:30 the night before to 06:00 in Honolulu (08:30 to 16:00 UTC), filed under the day they woke
    const vars = { date: day, notes: null, bedtime: `${day}T08:30:00.000Z`, wakeupTime: `${day}T16:00:00.000Z`, sleepQuality: null };
    const log = await send(sleepMutations.create, vars);
    expect(log).toMatchObject({ date: midnight(day), sleepQuality: null, bedtime: vars.bedtime, wakeupTime: vars.wakeupTime });
    const overlap = await fails(send(sleepMutations.create, { ...vars, bedtime: `${day}T10:00:00.000Z` }));
    expect(overlap).toMatchObject({ status: 409, code: 'SLEEP_OVERLAP' });
    await expect(send(sleepMutations.update, { ...vars, id: log.id, prevDate: day, sleepQuality: 4 })).resolves.toMatchObject({ sleepQuality: 4 });
    await expect(send(sleepMutations.update, { ...vars, id: log.id, prevDate: day, sleepQuality: null })).resolves.toMatchObject({ sleepQuality: null });
    ids.sleep = log.id;
  });

  it('movement (intensity null), food (quantity null), fitrah', async () => {
    const activity = pick(await growthApi.fitnessActivities());
    const move = { date: day, notes: null, fitnessActivityId: activity.id, activityName: activity.name, intensity: null, quantity: 30, quantityUnit: 'minutes' as const };
    const m = await send(moveMutations.create, move);
    expect(m).toMatchObject({ date: midnight(day), fitnessIntensityId: null, quantity: 30, quantityUnit: 'minutes' });
    const intensity = (await growthApi.fitnessIntensities())[0]!;
    await expect(send(moveMutations.update, { ...move, id: m.id, prevDate: day, intensity })).resolves.toMatchObject({ fitnessIntensityId: intensity.id });

    const food = pick(await growthApi.nutritionFoods());
    const foodVars = { date: day, notes: null, nutritionFoodId: food.id, foodName: food.name, quantity: null };
    const n = await send(foodMutations.create, foodVars);
    expect(n).toMatchObject({ date: midnight(day), quantity: null });
    await expect(send(foodMutations.update, { ...foodVars, id: n.id, prevDate: day, quantity: 'Two dates' })).resolves.toMatchObject({ quantity: 'Two dates' });

    const practices = (await growthApi.fitrahPractices()).slice(0, 2);
    const fitrahVars = { date: day, notes: null, practices: practices.map((p) => ({ id: p.id, name: p.name })) };
    const r = await send(fitrahMutations.create, fitrahVars);
    expect(r).toMatchObject({ date: midnight(day) });
    await expect(send(fitrahMutations.update, { ...fitrahVars, id: r.id, prevDate: day, practices: fitrahVars.practices.slice(0, 1) })).resolves.toMatchObject({
      practices: [expect.objectContaining({ practiceId: practices[0]!.id })],
    });
    ids.fitness = m.id;
    ids.nutrition = n.id;
    ids.fitrahPractices = r.id;
  });

  it('skills and topics: create, rename, topic edits (PATCH), a progress log, archive and unarchive, ITEM_IN_USE, remove', async () => {
    const skill = await send(createSkill, { name: `Arabic ${stamp}` });
    expect(skill).toMatchObject({ archivedAt: null });
    await expect(send(renameSkill, { id: skill.id, name: `Arabic grammar ${stamp}` })).resolves.toMatchObject({ name: `Arabic grammar ${stamp}` });
    await expect(growthApi.topics(skill.id)).resolves.toEqual([]);
    const topic = await send(createTopic, { skillId: skill.id, name: 'Verbs', isPending: true });
    expect(topic).toMatchObject({ skillId: skill.id, isPending: true });
    await expect(send(updateTopic, { skillId: skill.id, id: topic.id, isPending: false })).resolves.toMatchObject({ isPending: false });

    const entry = { date: day, notes: null, skillId: skill.id, skillName: skill.name, skillTopicId: topic.id, skillTopicName: 'Verbs', progress: 50 };
    const log = await send(progressMutations.create, entry);
    expect(log).toMatchObject({ date: midnight(day), skillTopicId: topic.id, notes: null });
    await expect(send(progressMutations.update, { ...entry, id: log.id, prevDate: day, skillTopicId: null, skillTopicName: null })).resolves.toMatchObject({
      skillTopicId: null,
    });
    ids.skills = log.id;

    const other = await send(createTopic, { skillId: skill.id, name: 'Nouns', isPending: true });
    const at = new Date().toISOString();
    await expect(send(archiveTopic, { skillId: skill.id, id: other.id, at })).resolves.toMatchObject({ archivedAt: expect.any(String) });
    expect((await growthApi.topics(skill.id, true)).find((t) => t.id === other.id)).toMatchObject({ archivedAt: expect.any(String) });
    await expect(send(unarchiveTopic, { skillId: skill.id, id: other.id })).resolves.toMatchObject({ archivedAt: null });
    await expect(send(removeTopic, { skillId: skill.id, id: other.id })).resolves.toBeUndefined();

    // A skill with entries can't be deleted: 409 ITEM_IN_USE, whose details the handler reads
    const inUse = await fails(send(removeSkill, { id: skill.id }));
    expect(inUse).toMatchObject({ status: 409, code: 'ITEM_IN_USE', details: expect.objectContaining({ canArchive: true }) });
    await expect(resolveConflict(removeSkill, { id: skill.id }, inUse)).resolves.toMatchObject({ id: skill.id, archivedAt: expect.any(String) });
    await expect(send(unarchiveSkill, { id: skill.id })).resolves.toMatchObject({ archivedAt: null });
    await expect(send(archiveSkill, { id: skill.id, at })).resolves.toMatchObject({ archivedAt: expect.any(String) });
    await send(unarchiveSkill, { id: skill.id });
    expect((await growthApi.skills()).find((s) => s.id === skill.id)).toMatchObject({ usageCount: 1 });
    ids.skillId = skill.id;
  });

  it('every log reads back on its day: the lists for that one day and the day summary', async () => {
    const range = { startDate: day, endDate: day, page: 1, limit: 20 };
    const reads: [string, (p: typeof range) => Promise<{ items: { id: string; date: string }[] }>][] = [
      ['otherPrayers', worshipApi.otherPrayers],
      ['quran', worshipApi.quranLogs],
      ['dhikr', worshipApi.dhikrLogs],
      ['fasting', worshipApi.fastingLogs],
      ['charity', worshipApi.charityLogs],
      ['islamicStudy', growthApi.studyLogs],
      ['skills', growthApi.skillLogs],
      ['sleep', growthApi.sleepLogs],
      ['fitness', growthApi.fitnessLogs],
      ['nutrition', growthApi.nutritionLogs],
      ['fitrahPractices', growthApi.fitrahLogs],
    ];
    for (const [key, read] of reads) {
      const { items } = await read(range);
      expect(items).toEqual([expect.objectContaining({ id: ids[key], date: midnight(day) })]);
      // Nothing leaks onto the day before, as a zone-shifted date would
      await expect(read({ ...range, startDate: dayBefore, endDate: dayBefore })).resolves.toMatchObject({ items: [] });
    }
    const summary = await trackingSummaryApi.day(day);
    for (const key of ['dailyPrayers', ...reads.map(([k]) => k)] as const) {
      expect((summary[key as keyof typeof summary] as { id: string }[]).map((e) => e.id)).toEqual([ids[key]]);
    }
    const days = await trackingSummaryApi.days(dayBefore, day);
    expect(days.days.find((d) => d.date === day)?.total).toBeGreaterThanOrEqual(12);
    expect(days.days.find((d) => d.date === dayBefore)?.total ?? 0).toBe(0);
    // Rhythm counts the day in every area its logs fill (tasks only once done)
    const insights = await rhythmApi.insights(dayBefore, day, new Date().toISOString().slice(0, 10));
    expect(insights.days.map((d) => d.date)).toEqual([day]);
    expect(insights.days[0]!.areas).toEqual(expect.arrayContaining(['prayer', 'quran', 'dhikr', 'fasting', 'charity', 'study', 'skills', 'health']));
  });

  it('a log using an archived item: 422 ITEM_ARCHIVED with { field, id }, which the app resolves', async () => {
    const activity = await send<Parameters<typeof addGrowthListItem.request>[0], ListItem>(addGrowthListItem, { list: 'fitness-activities', name: `Swim ${stamp}` });
    await request('POST /customization/fitness-activities/{id}/archive', { path: { id: activity.id } });
    const move = { date: dayBefore, notes: null, fitnessActivityId: activity.id, activityName: activity.name, intensity: null, quantity: 1, quantityUnit: 'km' as const };
    const refused = await fails(send(moveMutations.create, move));
    expect(refused).toMatchObject({ status: 422, code: 'ITEM_ARCHIVED', details: { field: 'fitnessActivityId', id: activity.id }, fieldErrors: [] });
    const log = await resolveConflict(moveMutations.create, move, refused);
    expect(log).toMatchObject({ fitnessActivityId: activity.id, date: midnight(dayBefore) });
    await send(moveMutations.clear, { id: log.id, date: dayBefore });
  });

  it('clears every log (204, no body)', async () => {
    await send(clearDailyPrayer, { date: day, id: ids.dailyPrayers! });
    await send(clearOtherPrayer, { date: day, id: ids.otherPrayers! });
    await send(clearQuran, { date: day, id: ids.quran! });
    await send(clearDhikr, { date: day, id: ids.dhikr! });
    await send(fastingMutations.clear, { date: day, id: ids.fasting! });
    await send(charityMutations.clear, { date: day, id: ids.charity! });
    for (const [def, key] of [
      [studyMutations.clear, 'islamicStudy'],
      [progressMutations.clear, 'skills'],
      [sleepMutations.clear, 'sleep'],
      [moveMutations.clear, 'fitness'],
      [foodMutations.clear, 'nutrition'],
      [fitrahMutations.clear, 'fitrahPractices'],
    ] as const) {
      const res = await sendRaw(def.request({ id: ids[key]!, date: day }, ctx));
      expect(res.status).toBe(204);
    }
    const summary = await trackingSummaryApi.day(day);
    expect(summary).toMatchObject({ dailyPrayers: [], quran: [], skills: [], sleep: [] });
    // With its only entry gone, the skill can be deleted
    await expect(send(removeSkill, { id: ids.skillId! })).resolves.toBeUndefined();
  });
});

// ── Intentions, holds and tasks ────────────────────────────────────────────────

describe('Intentions, holds and tasks: dates are the person’s day at midnight UTC, a task up to a year ahead', () => {
  it('an intention, held for days, and tasks on it: written, read back, edited to nulls, cleared', async () => {
    const statuses = await intentionsApi.taskStatuses();
    const priorities = await intentionsApi.taskPriorities();
    const intention = await send<{ name: string }, Intention>(createIntention, { name: `Seek knowledge ${stamp}` });
    expect(intention).toMatchObject({ archivedAt: null });
    await expect(send(renameIntention, { id: intention.id, name: `Seek knowledge, always ${stamp}` })).resolves.toMatchObject({ id: intention.id });

    // A hold from yesterday, open-ended, notes left out
    const holdVars: HoldVars = { intentionId: intention.id, intentionName: intention.name, startDate: day, endDate: null, notes: null, day: today };
    const hold = await send<HoldVars, IntentionHold>(createHold, holdVars);
    expect(hold).toMatchObject({ intentionId: intention.id, startDate: midnight(day), endDate: null, date: midnight(today), notes: null });
    const ended = await send(updateHold, { ...holdVars, id: hold.id, endDate: today, notes: 'Every morning' });
    expect(ended).toMatchObject({ endDate: midnight(today), notes: 'Every morning' });
    await expect(send(updateHold, { ...holdVars, id: hold.id, endDate: today, notes: null })).resolves.toMatchObject({ notes: null });
    expect(mine(await readAll(intentionsApi.holds, { startDate: today, endDate: today })).map((h) => h.id)).toEqual([hold.id]);
    expect(mine(await readAll(intentionsApi.holds, { startDate: dayBefore, endDate: dayBefore }))).toEqual([]);

    const todo = statusId(statuses, 'todo');
    const high = priorityId(priorities, 'high');
    const taskVars = (title: string, date: string, extra: Partial<TaskVars> = {}): TaskVars => ({
      title,
      date,
      intentionId: intention.id,
      intentionName: intention.name,
      statusId: todo,
      priorityId: high,
      status: refRow(statuses, todo),
      priority: refRow(priorities, high),
      notes: null,
      today,
      ...extra,
    });
    // Yesterday, on the intention; one with nothing but a title; one most of a year ahead
    const task = await send<TaskVars, Task>(createTask, taskVars('Read the chapter on wudu', day));
    expect(task).toMatchObject({ date: midnight(day), intentionId: intention.id, taskStatusId: todo, taskPriorityId: high, notes: null });
    const bare = await send<TaskVars, Task>(createTask, taskVars('Call Nani', day, { intentionId: null, intentionName: null, statusId: null, priorityId: null }));
    expect(bare).toMatchObject({ intentionId: null, intention: null, taskStatusId: null, taskStatus: null, taskPriorityId: null, taskPriority: null });
    expect(statusOf(bare, statuses)).toBe('todo');
    const ahead = shiftDay(today, 300);
    const later = await send<TaskVars, Task>(createTask, taskVars('Plan the next Ramadan', ahead));
    expect(later).toMatchObject({ date: midnight(ahead) });

    // Marked done, the intention, importance and note taken off
    const done = await send(updateTask, {
      ...taskVars(task.title, day, { statusId: statusId(statuses, 'done'), priorityId: null, intentionId: null, intentionName: null }),
      id: task.id,
      prevDate: day,
    });
    expect(done).toMatchObject({ intentionId: null, taskPriorityId: null, notes: null });
    expect(statusOf(done, statuses)).toBe('done');
    await expect(send(updateTask, { ...taskVars(task.title, day, { notes: 'After Fajr' }), id: task.id, prevDate: day })).resolves.toMatchObject({
      notes: 'After Fajr',
      intentionId: intention.id,
    });

    expect(mine(await readAll(intentionsApi.tasks, { startDate: day, endDate: day })).map((t) => t.id).sort()).toEqual([task.id, bare.id].sort());
    expect(mine(await readAll(intentionsApi.tasks, { startDate: ahead, endDate: ahead })).map((t) => t.id)).toEqual([later.id]);
    expect(mine(await readAll(intentionsApi.tasks, { startDate: dayBefore, endDate: dayBefore }))).toEqual([]);

    // The day summary has the day's tasks and the holds that cover it
    const summary = await trackingSummaryApi.day(day);
    expect(mine(summary.tasks).map((t) => t.id).sort()).toEqual([task.id, bare.id].sort());
    expect(mine(summary.intentions)).toEqual([expect.objectContaining({ id: hold.id, intentionId: intention.id })]);
    if (!isProd) expect((await trackingSummaryApi.days(day, day)).days[0]?.counts).toMatchObject({ tasks: 2 });
    else expect((await trackingSummaryApi.days(day, day)).days[0]?.counts.tasks).toBeGreaterThanOrEqual(2);

    // In use (the hold, the task and the one ahead): removing it archives it instead; then archived and brought back by hand
    const inUse = await fails(send(removeIntention, { id: intention.id }));
    expect(inUse).toMatchObject({ status: 409, code: 'ITEM_IN_USE', details: expect.objectContaining({ canArchive: true }) });
    await expect(resolveConflict(removeIntention, { id: intention.id }, inUse)).resolves.toMatchObject({ id: intention.id, archivedAt: expect.any(String) });
    expect((await intentionsApi.intentions(true)).find((i) => i.id === intention.id)).toMatchObject({ archivedAt: expect.any(String), usageCount: 3 });
    expect((await intentionsApi.intentions()).some((i) => i.id === intention.id)).toBe(false);

    // A task on the archived intention: 422 ITEM_ARCHIVED, and the app brings it back and sends the task again
    const onArchived = taskVars('Revise the notes', today);
    const refused = await fails(send(createTask, onArchived));
    expect(refused).toMatchObject({ status: 422, code: 'ITEM_ARCHIVED', details: { field: 'intentionId', id: intention.id } });
    const resent = await resolveConflict<TaskVars, Task>(createTask, onArchived, refused);
    expect(resent).toMatchObject({ intentionId: intention.id, date: midnight(today) });

    await expect(send(archiveIntention, { id: intention.id, at: new Date().toISOString() })).resolves.toMatchObject({ archivedAt: expect.any(String) });
    await expect(send(unarchiveIntention, { id: intention.id })).resolves.toMatchObject({ archivedAt: null });
    // Written again while archived: 409, and the handler unarchives it
    await send(archiveIntention, { id: intention.id, at: new Date().toISOString() });
    const words = { name: `seek knowledge, always ${stamp}` };
    const taken = await fails(send(createIntention, words));
    await expect(resolveConflict(createIntention, words, taken)).resolves.toMatchObject({ id: intention.id, archivedAt: null });

    // Cleared (204): then nothing uses it, and it can be removed
    for (const t of [task, bare, later, resent]) {
      const res = await sendRaw(clearTask.request({ id: t.id, date: t.date.slice(0, 10) }, ctx));
      expect(res.status).toBe(204);
    }
    expect((await sendRaw(clearHold.request({ id: hold.id, day: today }, ctx))).status).toBe(204);
    await expect(send(removeIntention, { id: intention.id })).resolves.toBeUndefined();
    expect(mine(await intentionsApi.intentions(true))).toEqual([]);
  });
});

// ── Error shapes and the transport ─────────────────────────────────────────────

describe('The routine and goals', () => {
  it('every write the app makes, and what it reads back', async () => {
    const day = localDay(ZONE);
    const plan = { unit: 'PAGES' as const, target: 2, days: [0, 1, 2, 3, 4, 5, 6], prayers: [], steps: [] };
    const make = (name: string) => send(routineWrites.createItem, { kind: 'QURAN', name, refId: null, part: 'ANY', startDate: day, sortOrder: 0, createdAt: midnight(day), ...plan });
    const item = await make('Quran');
    const mistake = await make('Added by mistake');
    await expect(send(routineWrites.updateItem, { id: item.id, name: 'Quran after Fajr', refId: null, part: 'MORNING' })).resolves.toMatchObject({ name: 'Quran after Fajr', part: 'MORNING' });
    await expect(send(routineWrites.orderItems, { ids: [mistake.id, item.id] })).resolves.toBeDefined();
    await send(routineWrites.removeItem, { id: mistake.id, from: day });
    await expect(send(routineWrites.setDay, { itemId: item.id, date: day, amount: 1, unit: 'PAGES', steps: [], raise: true, total: 1, kind: 'QURAN' })).resolves.toMatchObject({ amount: 1 });
    await send(routineWrites.planItem, { id: item.id, from: day, ...plan, target: 3 });

    const goal = await send(routineWrites.createGoal, { kind: 'STEPS', title: 'Memorise Al-Mulk', itemId: null, unit: null, target: 2, startDate: day, endDate: null, steps: [{ id: 'one', title: 'Verses 1 to 5', doneOn: null }, { id: 'two', title: 'Verses 6 to 11', doneOn: null }], createdAt: midnight(day) });
    await expect(send(routineWrites.setGoalStep, { id: goal.id, stepId: goal.steps[0].id, doneOn: day })).resolves.toMatchObject({ value: 1 });
    await expect(send(routineWrites.endGoal, { id: goal.id, endedOn: day })).resolves.toMatchObject({ endedOn: day });
    await expect(send(routineWrites.updateGoal, { id: goal.id, kind: 'STEPS', title: 'Memorise Surah Al-Mulk', target: 2, endDate: null, steps: goal.steps })).resolves.toMatchObject({ title: 'Memorise Surah Al-Mulk' });

    await expect(routineApi.items()).resolves.toEqual(expect.arrayContaining([expect.objectContaining({ id: item.id })]));
    await expect(routineApi.goals()).resolves.toEqual(expect.arrayContaining([expect.objectContaining({ id: goal.id })]));
    await expect(rhythmApi.firstDay()).resolves.toBeDefined();

    await send(routineWrites.pauseItem, { id: item.id, from: shiftDay(day, 1) });
    await send(routineWrites.resumeItem, { id: item.id, from: shiftDay(day, 1) });
    await expect(send(routineWrites.archiveItem, { id: item.id, from: shiftDay(day, 1) })).resolves.toMatchObject({ archivedAt: expect.any(String) });
    await expect(send(routineWrites.unarchiveItem, { id: item.id, from: shiftDay(day, 1) })).resolves.toMatchObject({ archivedAt: null });
    // Nothing of it is left on the account
    await send(routineWrites.removeGoal, { id: goal.id });
    await send(routineWrites.setDay, { itemId: item.id, date: day, amount: 0, unit: 'PAGES', steps: [], raise: false, total: 0, kind: 'QURAN' });
    await send(routineWrites.removeItem, { id: item.id, from: day });
  });
});

describe('Error shapes', () => {
  it('422 VALIDATION_ERROR lists each field (body and query) in fieldErrors', async () => {
    const activity = (await worshipApi.quranActivityTypes())[0]!;
    const bad = await fails(send(logQuran, { date: day, surahNumber: 999, surahName: '', quranActivityTypeId: activity.id, versesCount: 0, juzzNumber: null }));
    expect(bad).toMatchObject({ status: 422, code: 'VALIDATION_ERROR' });
    expect(bad.fieldErrors).toEqual(
      expect.arrayContaining([
        { location: 'body', path: 'surahNumber', message: expect.any(String) },
        { location: 'body', path: 'versesCount', message: expect.any(String) },
      ])
    );
    const query = await fails(trackingSummaryApi.day('18-12-2026'));
    expect(query).toMatchObject({ status: 422, code: 'VALIDATION_ERROR', fieldErrors: [{ location: 'query', path: 'date', message: expect.any(String) }] });
  });

  it('404 for a log that isn’t there, and for a session that isn’t', async () => {
    const activity = (await worshipApi.quranActivityTypes())[0]!;
    const missing = await fails(
      send(updateQuran, { id: 'cmxsu455w00df6u3g4bdmt6pz', date: day, surahNumber: 1, surahName: '', quranActivityTypeId: activity.id, versesCount: 1, juzzNumber: null })
    );
    expect(missing).toMatchObject({ status: 404, code: expect.any(String), fieldErrors: [] });
    expect(await fails(authApi.revokeSession('cmxsu455w00df6u3g4bdmt6pz'))).toMatchObject({ status: 404, code: 'SESSION_NOT_FOUND' });
  });

  // One wrong current password of the five an account may give in 15 minutes
  it('403 INVALID_PASSWORD for a wrong password on a signed-in step', async () => {
    expect(await fails(authApi.changePassword('Not-mine-1!', 'Other-pass-9!'))).toMatchObject({ status: 403, code: 'INVALID_PASSWORD' });
  });
});

describe('Idempotency-Key', () => {
  it('a replay answers the same status and data, marked replayed; the key with another body is 422', async () => {
    const type = (await worshipApi.dhikrTypes())[0]!;
    const req = logDhikr.request({ date: dayBefore, dhikrTypeId: type.id, typeName: type.name, count: 7 }, ctx);
    const key = randomUUID();
    const first = await sendRaw<{ id: string }>(req, key);
    const again = await sendRaw<{ id: string }>(req, key);
    expect(again.status).toBe(first.status);
    expect(again.data).toEqual(first.data);
    expect(String(again.headers['idempotent-replayed'])).toBe('true');
    expect((await worshipApi.dhikrLogs({ startDate: dayBefore, endDate: dayBefore, page: 1, limit: 20 })).total).toBe(1);

    const reused = await fails(sendRaw({ ...req, body: { ...(req.body as object), count: 8 } }, key));
    expect(reused).toMatchObject({ status: 422, code: 'IDEMPOTENCY_KEY_REUSED' });

    // The key covers POSTs (the spec's word): a DELETE sent again answers 404, which the outbox counts as done (src/sync/classify.ts)
    const clear = clearDhikr.request({ id: first.data!.data.id, date: dayBefore }, ctx);
    const clearKey = randomUUID();
    expect((await sendRaw(clear, clearKey)).status).toBe(204);
    expect(await fails(sendRaw(clear, clearKey))).toMatchObject({ status: 404 });
  });
});

describe('401 → refresh → retry', () => {
  it('an expired access token is refreshed once (rotating the refresh token) and the calls retried', async () => {
    const before = tokenStore.get()!;
    await tokenStore.set({ accessToken: 'expired', refreshToken: before.refreshToken });
    const [profile, sessions] = await Promise.all([usersApi.profile(), authApi.sessions()]);
    expect(profile.email).toBe(email);
    expect(sessions.length).toBeGreaterThan(0);
    const after = tokenStore.get()!;
    expect(after.accessToken).not.toBe('expired');
    expect(after.refreshToken).not.toBe(before.refreshToken);
    // The refresh itself, as the app calls it
    const next = await refreshTokens();
    expect(next).toMatchObject({ accessToken: expect.any(String), refreshToken: expect.any(String) });
  });

  it('a refused refresh ends in 401 SESSION_EXPIRED, and the request is not replayed', async () => {
    const mine = tokenStore.get()!;
    await tokenStore.set({ accessToken: 'expired', refreshToken: 'not-a-refresh-token' });
    expect(await fails(usersApi.profile())).toMatchObject({ status: 401, code: 'SESSION_EXPIRED' });
    await tokenStore.set(mine);
  });
});

// ── The account ────────────────────────────────────────────────────────────────

/**
 * Production: sets the test account's password back, trying again on a
 * network fault, a timeout, a 429 or a server error, so a passing fault
 * doesn't leave it changed. If a try's answer was lost after the change went
 * through, the next try is refused; signing in with the old password then
 * shows it is back. If it still fails, docs/ARCHITECTURE.md ›
 * "The contract against production" says how to set it back by hand.
 */
async function changePasswordBack(current: string, original: string): Promise<{ tokens: { accessToken: string; refreshToken: string } }> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await authApi.changePassword(current, original);
    } catch (error) {
      const { status } = toApiError(error);
      const passing = !status || status === 408 || status === 429 || status >= 500;
      if (passing && attempt < 4) {
        await new Promise((r) => setTimeout(r, 5000 * attempt));
        continue;
      }
      if (attempt > 1) {
        const back = await authApi.login(email, original).catch(() => null);
        if (back) return back;
      }
      console.error(
        '[e2e prod] the test account\'s password is left as E2E_PASSWORD followed by "#2": ' +
          'set it back as docs/ARCHITECTURE.md › "The contract against production" says'
      );
      throw error;
    }
  }
}

describe('The account', () => {
  withPassword('password change, a second device, revoke, logout, logout everywhere', async () => {
    // Production changes the test account's password and straight back (tried again on a passing fault),
    // to one derived from it, so it is known if the change back fails for good
    const changed = isProd ? `${password}#2` : 'Quiet-dusk25';
    const res = await authApi.changePassword(password, changed);
    // A fresh session for this device; the old one has ended
    await tokenStore.set(res.tokens);
    if (isProd) await tokenStore.set((await changePasswordBack(changed, password)).tokens);
    else password = changed;
    const other = await authApi.login(email, password);
    expect(other.user.email).toBe(email);
    const target = (await authApi.sessions()).find((s) => !s.current)!;
    await expect(authApi.revokeSession(target.id)).resolves.toBeNull();
    const third = await authApi.login(email, password);
    await expect(authApi.logout(third.tokens.refreshToken)).resolves.toBeNull();
    await expect(authApi.logoutAll()).resolves.toBeDefined();
    expect(await fails(authApi.session())).toMatchObject({ code: 'SESSION_EXPIRED' });
  });

  if (isProd) {
    it('forgot password for an address with no account: the same answers, and no email', async () => {
      const nobody = `e2e.contract.nobody.${stamp}@example.com`;
      await expect(authApi.forgotPassword(nobody)).resolves.toMatchObject({ message: expect.any(String) });
      await expect(authApi.resendResetOtp(nobody)).resolves.toMatchObject({ message: expect.any(String) });
    });
  }

  itLocal('the code is read from the database (e2e/prod-account.e2e.test.ts covers it, step by step)')('forgot password: code, resend, reset token, new password', async () => {
    await expect(authApi.forgotPassword(email)).resolves.toMatchObject({ message: expect.any(String) });
    await expect(authApi.resendResetOtp(email)).resolves.toMatchObject({ message: expect.any(String) });
    const { resetToken } = await authApi.verifyResetOtp(email, latestOtp(email, 'PASSWORD_RESET'));
    password = 'Quiet-noon26';
    const res = await authApi.resetPassword(resetToken, password);
    expect(res.user.email).toBe(email);
    await tokenStore.set((await authApi.login(email, password)).tokens);
  });

  itLocal('the test account keeps its email and is never deleted')('change email, then delete the account', async () => {
    await expect(usersApi.requestEmailChange(newEmail, password)).resolves.toBeDefined();
    await expect(usersApi.confirmEmailChange(latestOtp(email, 'EMAIL_CHANGE'))).resolves.toMatchObject({ message: expect.any(String) });
    await expect(usersApi.profile()).resolves.toMatchObject({ email: newEmail });
    email = newEmail;
    await expect(authApi.initiateDeletion(password)).resolves.toBeDefined();
    await expect(authApi.confirmDeletion(latestOtp(newEmail, 'ACCOUNT_DELETION'))).resolves.toBeDefined();
    await tokenStore.clear();
  });
});

/**
 * Production: routes this suite can't call on the test account, each with why.
 * The ones that need an emailed code are called by e2e/prod-account.e2e.test.ts,
 * step by step, with the code from the test account's inbox.
 */
function notCalledInProd(): Record<string, string> {
  if (!isProd) return {};
  const byCode = 'needs an emailed code: e2e/prod-account.e2e.test.ts';
  const never = 'the test account keeps its email and is never deleted';
  const skipped: Record<string, string> = {
    'POST /auth/register': byCode,
    'POST /auth/verify-email': byCode,
    'POST /auth/verify-reset-otp': byCode,
    'POST /auth/reset-password': byCode,
    'POST /users/email/request': never,
    'POST /users/email/confirm': never,
    'POST /auth/delete-account/initiate': never,
    'POST /auth/delete-account/confirm': never,
  };
  if (wasOnboarded) skipped['POST /users/onboarding'] = 'the test account was onboarded by an earlier run (onboarding is once only)';
  if (!account.password) {
    for (const route of ['POST /auth/login', 'PUT /auth/password', 'DELETE /auth/sessions/{id}', 'POST /auth/logout', 'POST /auth/logout-all']) {
      skipped[route] = 'signed in with tokens alone (no E2E_PASSWORD)';
    }
  }
  return skipped;
}

describe('Coverage', () => {
  it('every route in the response contract answered here with a success that passed it', () => {
    const skipped = notCalledInProd();
    const missed = Object.keys(responses).filter((route) => !__checkedRoutesForTests().has(route) && !(route in skipped));
    if (isProd) console.info(`Routes not called on production:\n${Object.entries(skipped).map(([r, why]) => `  ${r}: ${why}`).join('\n')}`);
    expect(missed).toEqual([]);
  });
});
