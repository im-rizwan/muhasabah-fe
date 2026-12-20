import { __setAdapterForTests, http, setSessionExpiredHandler } from '@/api/client';
import { toApiError, type ApiError } from '@/api/errors';
import { prayerTimesApi, type PrayerTimesConfig } from '@/api/prayer-times';
import { trackingPrayersApi, type DailyPrayerLog, type PrayerLocation } from '@/api/tracking-prayers';
import { trackingSummaryApi } from '@/api/tracking-summary';
import { usersApi } from '@/api/users';
import { savePrayerAdjustments, savePrayerConfig } from '@/features/prayer-times/mutations';
import { addPrayerLocation, clearDailyPrayer, logDailyPrayer, updateDailyPrayer } from '@/features/today/mutations';
import type { OutboxRequest } from '@/sync/types';
import { onboardOnce, openAccount, testAccount } from './account';
import { nodeHttpAdapter } from './node-adapter';
import { isProd, itLocal } from './target';

/**
 * Today and Prayer times (modules 03, 04) against the real API: every endpoint
 * the screens read, and every write sent exactly as the outbox would send it
 * (the request built by each offline mutation definition).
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

const fails = (p: Promise<unknown>) =>
  p.then(
    () => {
      throw new Error('expected a failure');
    },
    (e: unknown) => toApiError(e) as ApiError
  );

/** Sends a write the way the sync engine does (src/sync/engine.ts). */
async function send<T>(req: OutboxRequest): Promise<T> {
  const res = await http.request<{ data: T } | null>({ method: req.method, url: req.path, data: req.body });
  return res.data?.data as T;
}

const ctx = { clientId: 'local-e2e' };

/** The latest day on or before `day` (YYYY-MM-DD) that falls on `weekday` (0 = Sunday), at least a day back. */
function weekday(day: string, wd: number): string {
  const [y, m, d] = day.split('-').map(Number);
  const date = new Date(Date.UTC(y!, m! - 1, d! - 1));
  while (date.getUTCDay() !== wd) date.setUTCDate(date.getUTCDate() - 1);
  return date.toISOString().slice(0, 10);
}
const stamp = Date.now();
const { email, password } = testAccount(`e2e.today.${stamp}@example.com`, 'Quiet-dawn24');

/** The server's "today" for a profile in Pune (Asia/Kolkata), as the app sends it: YYYY-MM-DD. */
let today = '';
let statusId: Record<string, string> = {};

beforeAll(async () => {
  __setAdapterForTests(nodeHttpAdapter);
  setSessionExpiredHandler(null);
  await openAccount(email, password);
});

describe('Prayer times (flows/03)', () => {
  itLocal('needs a fresh account')('PT-Not-set: 404 before any configuration', async () => {
    expect(await fails(prayerTimesApi.config())).toMatchObject({ status: 404 });
    expect(await fails(prayerTimesApi.today())).toMatchObject({ status: 404 });
  });

  it('PT-Manual-incomplete: by hand needs all five times (400)', async () => {
    await onboardOnce({ displayName: 'Aisha', age: 29, city: 'Pune', country: 'India' });
    const bad = await fails(send({ method: 'PUT', path: '/prayer-times/config', body: { calculationMode: 'MANUAL', manualTimes: { fajr: '05:12' } } }));
    expect(bad.status).toBeGreaterThanOrEqual(400);
    expect(bad.status).toBeLessThan(500);
  });

  itLocal('the test account has coordinates')('PT-No-location: calculated with no coordinates on the profile is refused', async () => {
    const res = await fails(send(savePrayerConfig.request({ calculationMode: 'AUTOMATIC', apiMethod: 'KARACHI' }, ctx)));
    expect(res.status).toBe(400);
  });

  it('PT-Manual: five hand-entered times are today’s times', async () => {
    const manualTimes = { fajr: '05:12', zuhr: '12:40', asr: '16:05', maghrib: '18:20', isha: '19:45' };
    const config = await send<PrayerTimesConfig>(savePrayerConfig.request({ calculationMode: 'MANUAL', manualTimes }, ctx));
    expect(config).toMatchObject({ calculationMode: 'MANUAL', manualFajr: '05:12', manualIsha: '19:45' });
    const times = await prayerTimesApi.today();
    expect(times).toMatchObject({ ...manualTimes, source: 'MANUAL', stale: false });
    expect(times.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    today = times.date;
  });

  it('PT-Settings: switching to calculated clears the hand-entered times; /today has sunrise and tomorrow’s Fajr', async () => {
    await usersApi.updateProfile({ latitude: 18.52, longitude: 73.86 });
    const config = await send<PrayerTimesConfig>(savePrayerConfig.request({ calculationMode: 'AUTOMATIC', apiMethod: 'KARACHI' }, ctx));
    expect(config).toMatchObject({ calculationMode: 'AUTOMATIC', apiMethod: 'KARACHI', manualFajr: null });
    const times = await prayerTimesApi.today();
    expect(times.source).toBe('API');
    for (const t of [times.fajr, times.zuhr, times.asr, times.maghrib, times.isha, times.sunrise, times.tomorrowFajr]) {
      expect(t).toMatch(/^\d{2}:\d{2}$/);
    }
    expect(times.timezone).toBe('Asia/Kolkata');
    expect(times.jumuah === null || times.jumuah === times.zuhr).toBe(true);
  });

  it('PT-Adjust: PATCH /adjustments moves /today; out of −15…+15 is refused', async () => {
    // Relative to the adjustments already saved (none on a fresh account; production's test account may have some)
    const prev = await prayerTimesApi.config();
    const before = await prayerTimesApi.today();
    const adjustments = { fajrAdjustment: 2, zuhrAdjustment: 0, asrAdjustment: -15, maghribAdjustment: 0, ishaAdjustment: 15 };
    const config = await send<PrayerTimesConfig>(savePrayerAdjustments.request({ adjustments, calculated: null }, ctx));
    expect(config).toMatchObject(adjustments);
    const after = await prayerTimesApi.today();
    const mins = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
    expect(mins(after.fajr) - mins(before.fajr)).toBe(2 - prev.fajrAdjustment);
    expect(mins(after.asr) - mins(before.asr)).toBe(-15 - prev.asrAdjustment);
    const tooFar = await fails(send(savePrayerAdjustments.request({ adjustments: { ...adjustments, fajrAdjustment: 16 }, calculated: null }, ctx)));
    expect(tooFar.status).toBeGreaterThanOrEqual(400);
    expect(tooFar.status).toBeLessThan(500);
  });

  it('PT-Method: a new method keeps the adjustments (api note 43)', async () => {
    const config = await send<PrayerTimesConfig>(savePrayerConfig.request({ calculationMode: 'AUTOMATIC', apiMethod: 'MWL' }, ctx));
    expect(config).toMatchObject({ apiMethod: 'MWL', fajrAdjustment: 2, ishaAdjustment: 15 });
    await expect(prayerTimesApi.config()).resolves.toMatchObject({ apiMethod: 'MWL', asrAdjustment: -15 });
  });

  it('PT-Refreshing: POST /refresh answers with today’s times', async () => {
    const times = await prayerTimesApi.refresh();
    expect(times).toMatchObject({ source: 'API', stale: false });
    expect(times.fajr).toMatch(/^\d{2}:\d{2}$/);
  });
});

describe('Today and daily prayers (flows/04)', () => {
  it('reads the four statuses and the places to pray', async () => {
    const statuses = await trackingPrayersApi.statuses();
    expect(statuses.map((s) => s.name).sort()).toEqual(['MISSED', 'PRAYED_LATE', 'PRAYED_ON_TIME', 'QADA']);
    statusId = Object.fromEntries(statuses.map((s) => [s.name, s.id]));
    const places = await trackingPrayersApi.locations();
    expect(places.length).toBeGreaterThan(0);
    expect(places[0]).toMatchObject({ id: expect.any(String), name: expect.any(String) });
  });

  it('TD-First-day: an empty day summary', async () => {
    const day = await trackingSummaryApi.day(today);
    expect(day.dailyPrayers).toEqual([]);
    expect(day).toHaveProperty('quran');
    expect(day).toHaveProperty('intentions');
  });

  let fajr: DailyPrayerLog;

  it('TD-Logged: one tap = POST with the status only; the summary and the list show it', async () => {
    const vars = { date: today, prayerName: 'FAJR' as const, prayerStatusId: statusId.PRAYED_ON_TIME!, statusName: 'PRAYED_ON_TIME' as const };
    const req = logDailyPrayer.request(vars, ctx);
    expect(req.body).toEqual({ prayerName: 'FAJR', prayerStatusId: statusId.PRAYED_ON_TIME, date: today });
    fajr = await send<DailyPrayerLog>(req);
    expect(fajr).toMatchObject({ prayerName: 'FAJR', prayerStatusId: statusId.PRAYED_ON_TIME });
    const day = await trackingSummaryApi.day(today);
    expect(day.dailyPrayers).toHaveLength(1);
    expect(day.dailyPrayers[0]!.prayerStatus?.name).toBe('PRAYED_ON_TIME');
    const list = await trackingPrayersApi.daily(today);
    expect(list).toMatchObject({ total: 1 });
    expect(list.items[0]!.id).toBe(fajr.id);
  });

  it('a second POST for the same prayer and day is 409 PRAYER_ALREADY_LOGGED; onConflict turns it into a PUT', async () => {
    const vars = { date: today, prayerName: 'FAJR' as const, prayerStatusId: statusId.PRAYED_LATE!, statusName: 'PRAYED_LATE' as const };
    const req = logDailyPrayer.request(vars, ctx);
    const conflict = await fails(send(req));
    expect(conflict).toMatchObject({ status: 409, code: 'PRAYER_ALREADY_LOGGED' });
    const resolution = await logDailyPrayer.onConflict!(conflict, { request: req, vars });
    expect(resolution).toMatchObject({ method: 'PUT', path: `/tracking/prayers/daily/${fajr.id}` });
    await send(resolution as OutboxRequest);
    const list = await trackingPrayersApi.daily(today);
    expect(list.items[0]!.prayerStatusId).toBe(statusId.PRAYED_LATE);
  });

  it('B2: a blind tap (made before the day loaded) over that Fajr: the 409 keeps the log already there', async () => {
    const vars = { date: today, prayerName: 'FAJR' as const, prayerStatusId: statusId.PRAYED_ON_TIME!, statusName: 'PRAYED_ON_TIME' as const, blind: true };
    const req = logDailyPrayer.request(vars, ctx);
    // The mark stays on the device: the server would refuse an unknown field
    expect(req.body).toEqual({ prayerName: 'FAJR', prayerStatusId: statusId.PRAYED_ON_TIME, date: today });
    const conflict = await fails(send(req));
    expect(conflict).toMatchObject({ status: 409, code: 'PRAYER_ALREADY_LOGGED' });
    const resolution = await logDailyPrayer.onConflict!(conflict, { request: req, vars });
    expect(resolution).toEqual({
      resolved: true,
      existing: true,
      // Changes of the tap made before it was sent go nowhere either (rereview2-m12 note 1)
      dropEdits: true,
      data: expect.objectContaining({ id: fajr.id, prayerName: 'FAJR', prayerStatusId: statusId.PRAYED_LATE }),
    });
    const list = await trackingPrayersApi.daily(today);
    expect(list.items.map((l) => [l.id, l.prayerStatusId])).toEqual([[fajr.id, statusId.PRAYED_LATE]]);
  });

  let place: PrayerLocation;

  it('TD-Add-place: POST a place; the same name again (any case) is 409', async () => {
    const name = `Masjid ${stamp}`;
    place = await send<PrayerLocation>(addPrayerLocation.request({ name }, ctx));
    expect(place).toMatchObject({ name });
    const dup = await fails(send(addPrayerLocation.request({ name: name.toUpperCase() }, ctx)));
    expect(dup.status).toBe(409);
    const places = await trackingPrayersApi.locations();
    expect(places.some((p) => p.id === place.id)).toBe(true);
  });

  it('B1: a taken place name resolves to the existing place (onConflict), never a dropped log', async () => {
    // Taken by one of theirs: that place
    const name = `Masjid ${stamp}`;
    const again = addPrayerLocation.request({ name: name.toLowerCase() }, ctx);
    const dup = await fails(send(again));
    expect(await addPrayerLocation.onConflict!(dup, { request: again, vars: { name: name.toLowerCase() } })).toEqual({
      resolved: true,
      data: expect.objectContaining({ id: place.id }),
    });

    // Taken by a built-in place
    const builtIn = addPrayerLocation.request({ name: 'masjid' }, ctx);
    const res = await addPrayerLocation.onConflict!(await fails(send(builtIn)), { request: builtIn, vars: { name: 'masjid' } });
    expect(res).toEqual({ resolved: true, data: expect.objectContaining({ name: 'Masjid', isDefault: true }) });

    // Taken by one they archived: the handler unarchives it, and its answer is that place
    const old = await send<PrayerLocation>(addPrayerLocation.request({ name: `Garden ${stamp}` }, ctx));
    await send({ method: 'POST', path: `/customization/prayer-locations/${old.id}/archive` });
    expect((await trackingPrayersApi.locations()).some((p) => p.id === old.id)).toBe(false);
    const archived = addPrayerLocation.request({ name: `garden ${stamp}` }, ctx);
    const conflict = await fails(send(archived));
    expect(conflict.status).toBe(409);
    const unarchive = await addPrayerLocation.onConflict!(conflict, { request: archived, vars: { name: `garden ${stamp}` } });
    expect(unarchive).toEqual({ method: 'POST', path: `/customization/prayer-locations/${old.id}/unarchive` });
    const back = await send<PrayerLocation>(unarchive as OutboxRequest);
    expect(back).toMatchObject({ id: old.id, archivedAt: null });
    expect((await trackingPrayersApi.locations()).some((p) => p.id === old.id)).toBe(true);
  });

  it('TD-Prayer-detail: PUT the status, place, presence and note', async () => {
    const req = updateDailyPrayer.request(
      {
        date: today,
        id: fajr.id,
        body: { prayerStatusId: statusId.PRAYED_ON_TIME, prayerLocationId: place.id, khushuRating: 4, notes: 'Quiet morning' },
      },
      ctx
    );
    await send(req);
    const log = (await trackingPrayersApi.daily(today)).items[0]!;
    expect(log).toMatchObject({ prayerLocationId: place.id, khushuRating: 4, notes: 'Quiet morning', prayerStatusId: statusId.PRAYED_ON_TIME });
    expect(log.prayerLocation?.name).toBe(place.name);
  });

  it('TD-Prayer-notprayed: clearing place, presence and note with nulls', async () => {
    await send(
      updateDailyPrayer.request(
        { date: today, id: fajr.id, body: { prayerStatusId: statusId.MISSED, prayerLocationId: null, khushuRating: null, notes: null } },
        ctx
      )
    );
    const log = (await trackingPrayersApi.daily(today)).items[0]!;
    expect(log).toMatchObject({ prayerStatusId: statusId.MISSED, prayerLocationId: null, khushuRating: null, notes: null });
  });

  it('a note over 500 characters is refused', async () => {
    const res = await fails(send(updateDailyPrayer.request({ date: today, id: fajr.id, body: { notes: 'a'.repeat(501) } }, ctx)));
    expect(res.status).toBeGreaterThanOrEqual(400);
    expect(res.status).toBeLessThan(500);
  });

  it('TD-Friday: Jumu’ah is for Fridays and shares the Zuhr slot', async () => {
    const notFriday = await fails(
      send(logDailyPrayer.request({ date: weekday(today, 4), prayerName: 'JUMMAH', prayerStatusId: statusId.PRAYED_ON_TIME!, statusName: 'PRAYED_ON_TIME' }, ctx))
    );
    expect(notFriday).toMatchObject({ status: 400, code: 'JUMMAH_NOT_FRIDAY' });
    const friday = weekday(today, 5);
    const jummah = await send<DailyPrayerLog>(
      logDailyPrayer.request({ date: friday, prayerName: 'JUMMAH', prayerStatusId: statusId.PRAYED_ON_TIME!, statusName: 'PRAYED_ON_TIME' }, ctx)
    );
    const zuhrVars = { date: friday, prayerName: 'ZUHR' as const, prayerStatusId: statusId.PRAYED_LATE!, statusName: 'PRAYED_LATE' as const };
    const req = logDailyPrayer.request(zuhrVars, ctx);
    const zuhr = await fails(send(req));
    expect(zuhr).toMatchObject({ status: 409, code: 'PRAYER_ALREADY_LOGGED' });
    // The conflict handler finds the Jumu'ah log, since both are one slot
    const resolution = await logDailyPrayer.onConflict!(zuhr, { request: req, vars: zuhrVars });
    expect(resolution).toMatchObject({ method: 'PUT', path: `/tracking/prayers/daily/${jummah.id}` });
    await send(clearDailyPrayer.request({ date: friday, id: jummah.id }, ctx));
  });

  it('TD-Worship-day: a past day logs with Made up (QADA); over a year back is refused', async () => {
    const [y, m, d] = today.split('-').map(Number);
    // Production: a past day picked at random, so the test account's earlier runs can't have logged its Isha
    const back = isProd ? 3 + Math.floor(Math.random() * 290) : 3;
    const past = new Date(Date.UTC(y!, m! - 1, d! - back)).toISOString().slice(0, 10);
    const log = await send<DailyPrayerLog>(
      logDailyPrayer.request({ date: past, prayerName: 'ISHA', prayerStatusId: statusId.QADA!, statusName: 'QADA' }, ctx)
    );
    const list = await trackingPrayersApi.daily(past);
    expect(list.items.map((l) => l.id)).toEqual([log.id]);
    expect((await trackingPrayersApi.daily(today)).items.some((l) => l.id === log.id)).toBe(false);
    const old = new Date(Date.UTC(y! - 1, m! - 1, d! - 2)).toISOString().slice(0, 10);
    const tooOld = await fails(
      send(logDailyPrayer.request({ date: old, prayerName: 'ISHA', prayerStatusId: statusId.QADA!, statusName: 'QADA' }, ctx))
    );
    expect(tooOld.status).toBe(422);
  });

  it('TD-Return: the day counts for the two days before today', async () => {
    const [y, m, d] = today.split('-').map(Number);
    const from = new Date(Date.UTC(y!, m! - 1, d! - 2)).toISOString().slice(0, 10);
    const to = new Date(Date.UTC(y!, m! - 1, d! - 1)).toISOString().slice(0, 10);
    const days = await trackingSummaryApi.days(from, to);
    expect(days).toMatchObject({ startDate: from, endDate: to });
    expect(days.days.every((x) => x.total === 0)).toBe(true);
  });

  it('Undo / Clear this log: DELETE, then a DELETE again is 404 (the outbox counts it as done)', async () => {
    await send(clearDailyPrayer.request({ date: today, id: fajr.id }, ctx));
    expect((await trackingPrayersApi.daily(today)).items).toEqual([]);
    const again = await fails(send(clearDailyPrayer.request({ date: today, id: fajr.id }, ctx)));
    expect(again.status).toBe(404);
  });
});
