import { ApiError } from '@/api/errors';
import { QueryClient } from '@tanstack/react-query';
import { trackingPrayerKeys, trackingPrayersApi, type DailyPrayerLog, type Paginated } from '@/api/tracking-prayers';
import { trackingSummaryKeys, type DaySummary } from '@/api/tracking-summary';
import { addPrayerLocation, clearDailyPrayer, logDailyPrayer, placeNameKey, sameName, updateDailyPrayer, type LogPrayerVars } from '../mutations';

jest.mock('@/services/kv-storage', () => {
  const actual = jest.requireActual('@/services/kv-storage');
  return { ...actual, createKeyValueStorage: () => actual.memoryStorage() };
});
jest.mock('expo-font', () => ({ useFonts: () => [true, null], isLoaded: () => true, loadAsync: jest.fn() }));

const ctx = { clientId: 'local-1' };
afterEach(() => jest.restoreAllMocks());
const vars: LogPrayerVars = { date: '2026-12-14', prayerName: 'ZUHR', prayerStatusId: 's-on', statusName: 'PRAYED_ON_TIME' };
const summary = (rows: DailyPrayerLog[]) => ({ date: '2026-12-14', dailyPrayers: rows }) as unknown as DaySummary;
const page = (rows: DailyPrayerLog[]): Paginated<DailyPrayerLog> => ({ items: rows, total: rows.length, page: 1, totalPages: 1, limit: 100 });
const row = (id: string, prayerName: DailyPrayerLog['prayerName'], extra: Partial<DailyPrayerLog> = {}): DailyPrayerLog => ({
  id,
  prayerName,
  prayerStatusId: 's-late',
  date: '2026-12-14T00:00:00.000Z',
  ...extra,
});

describe('logDailyPrayer', () => {
  it('one tap sends the status only: POST {prayerName, prayerStatusId, date}', () => {
    expect(logDailyPrayer.request(vars, ctx)).toEqual({
      method: 'POST',
      path: '/tracking/prayers/daily',
      body: { prayerName: 'ZUHR', prayerStatusId: 's-on', date: '2026-12-14' },
      clientId: 'local-1',
    });
  });

  it('the details sheet adds place, presence and note when given', () => {
    const req = logDailyPrayer.request({ ...vars, prayerLocationId: 'home', khushuRating: 4, notes: 'Calm' }, ctx);
    expect(req.body).toEqual({ prayerName: 'ZUHR', prayerStatusId: 's-on', date: '2026-12-14', prayerLocationId: 'home', khushuRating: 4, notes: 'Calm' });
  });

  it('replaces the slot in both caches, idempotently (Jumu’ah replaces Zuhr)', () => {
    const [onSummary, onList] = logDailyPrayer.optimistic!;
    const before = [row('a', 'FAJR'), row('b', 'ZUHR')];
    const jummah = { ...vars, prayerName: 'JUMMAH' as const };
    const once = onSummary!.update(summary(before), jummah, ctx) as DaySummary;
    const twice = onSummary!.update(once, jummah, ctx) as DaySummary;
    expect(twice.dailyPrayers.map((r) => [r.id, r.prayerName])).toEqual([
      ['a', 'FAJR'],
      ['local-1', 'JUMMAH'],
    ]);
    expect(twice.dailyPrayers[1]!.prayerStatus).toEqual({ id: 's-on', name: 'PRAYED_ON_TIME' });
    const list = onList!.update(page(before), jummah, ctx) as Paginated<DailyPrayerLog>;
    expect(list.items.map((r) => r.id)).toEqual(['a', 'local-1']);
    // Neither cache is created by an optimistic update
    expect(onSummary!.update(undefined, vars, ctx)).toBeUndefined();
  });

  it('409 PRAYER_ALREADY_LOGGED becomes a PUT to the log already there', async () => {
    jest.spyOn(trackingPrayersApi, 'daily').mockResolvedValue(page([row('srv-1', 'JUMMAH')]));
    const error = new ApiError(409, 'PRAYER_ALREADY_LOGGED', 'Already logged');
    const res = await logDailyPrayer.onConflict!(error, { request: logDailyPrayer.request(vars, ctx), vars: { ...vars, notes: 'x' } });
    expect(res).toEqual({ method: 'PUT', path: '/tracking/prayers/daily/srv-1', body: { prayerName: 'ZUHR', prayerStatusId: 's-on', notes: 'x' } });
  });

  it('Friday: Jumu’ah logged here over Zuhr logged elsewhere renames that log to Jumu’ah', async () => {
    jest.spyOn(trackingPrayersApi, 'daily').mockResolvedValue(page([row('srv-1', 'ZUHR', { date: '2026-12-18T00:00:00.000Z' })]));
    const jummah = { ...vars, date: '2026-12-18', prayerName: 'JUMMAH' as const };
    const error = new ApiError(409, 'PRAYER_ALREADY_LOGGED', 'Already logged');
    const res = await logDailyPrayer.onConflict!(error, { request: logDailyPrayer.request(jummah, ctx), vars: jummah });
    expect(res).toEqual({ method: 'PUT', path: '/tracking/prayers/daily/srv-1', body: { prayerName: 'JUMMAH', prayerStatusId: 's-on' } });
  });

  it('409 but the log is gone again (deleted elsewhere): sends the log once more, never drops it', async () => {
    jest.spyOn(trackingPrayersApi, 'daily').mockResolvedValue(page([row('srv-2', 'FAJR')]));
    const error = new ApiError(409, 'PRAYER_ALREADY_LOGGED', 'Already logged');
    const v = { ...vars, khushuRating: 4 };
    const res = await logDailyPrayer.onConflict!(error, { request: logDailyPrayer.request(v, ctx), vars: v });
    expect(res).toEqual({
      method: 'POST',
      path: '/tracking/prayers/daily',
      body: { prayerName: 'ZUHR', prayerStatusId: 's-on', date: '2026-12-14', khushuRating: 4 },
    });
  });

  // Note 2 (rereview-m12): a Friday saved before the slot check, with both a Zuhr and a Jumu'ah
  it('old Friday with both Zuhr and Jumu’ah: updates the same prayer’s log, and sends no prayerName when it is unchanged', async () => {
    const friday = '2026-12-18';
    const fri = { date: `${friday}T00:00:00.000Z` };
    jest.spyOn(trackingPrayersApi, 'daily').mockResolvedValue(page([row('srv-z', 'ZUHR', fri), row('srv-j', 'JUMMAH', fri)]));
    const jummah = { ...vars, date: friday, prayerName: 'JUMMAH' as const };
    const error = new ApiError(409, 'PRAYER_ALREADY_LOGGED', 'Already logged');
    expect(await logDailyPrayer.onConflict!(error, { request: logDailyPrayer.request(jummah, ctx), vars: jummah })).toEqual({
      method: 'PUT',
      path: '/tracking/prayers/daily/srv-j',
      body: { prayerStatusId: 's-on' },
    });
    const zuhr = { ...vars, date: friday };
    expect(await logDailyPrayer.onConflict!(error, { request: logDailyPrayer.request(zuhr, ctx), vars: zuhr })).toEqual({
      method: 'PUT',
      path: '/tracking/prayers/daily/srv-z',
      body: { prayerStatusId: 's-on' },
    });
  });

  // B2 (rereview-m12): a tap made while the day's logs weren't known
  describe('a blind tap (the day’s logs weren’t known)', () => {
    const blind: LogPrayerVars = { ...vars, blind: true };

    it('sends the same POST: blind is never in the body', () => {
      expect(logDailyPrayer.request(blind, ctx).body).toEqual({ prayerName: 'ZUHR', prayerStatusId: 's-on', date: '2026-12-14' });
    });

    it('409: keeps the log already there (no PUT over it), resolved as that existing log; its changes made before it was sent go nowhere', async () => {
      const there = row('srv-1', 'ZUHR', { prayerStatus: { id: 's-late', name: 'PRAYED_LATE' } });
      jest.spyOn(trackingPrayersApi, 'daily').mockResolvedValue(page([row('srv-0', 'FAJR'), there]));
      const error = new ApiError(409, 'PRAYER_ALREADY_LOGGED', 'Already logged');
      expect(await logDailyPrayer.onConflict!(error, { request: logDailyPrayer.request(blind, ctx), vars: blind })).toEqual({
        resolved: true,
        data: there,
        existing: true,
        dropEdits: true,
      });
    });

    it('409 but the log is gone again: sends the log once more', async () => {
      jest.spyOn(trackingPrayersApi, 'daily').mockResolvedValue(page([]));
      const res = await logDailyPrayer.onConflict!(new ApiError(409, 'PRAYER_ALREADY_LOGGED', ''), { request: logDailyPrayer.request(blind, ctx), vars: blind });
      expect(res).toEqual({ method: 'POST', path: '/tracking/prayers/daily', body: { prayerName: 'ZUHR', prayerStatusId: 's-on', date: '2026-12-14' } });
    });

    it('the kept log replaces the tap in both caches, as the server has it', () => {
      const qc = new QueryClient();
      const tapped = row('srv-1', 'ZUHR', { prayerStatusId: 's-on' });
      qc.setQueryData(trackingSummaryKeys.day('2026-12-14'), summary([row('a', 'FAJR'), tapped]));
      qc.setQueryData(trackingPrayerKeys.daily('2026-12-14'), page([tapped]));
      const there = row('srv-1', 'ZUHR', { prayerStatusId: 's-late' });
      logDailyPrayer.onSuccess!(there, blind, { clientId: 'local-1', queryClient: qc, existing: true });
      expect(qc.getQueryData<DaySummary>(trackingSummaryKeys.day('2026-12-14'))!.dailyPrayers).toEqual([row('a', 'FAJR'), there]);
      expect(qc.getQueryData<Paginated<DailyPrayerLog>>(trackingPrayerKeys.daily('2026-12-14'))!.items).toEqual([there]);
      // A log this tap made is already in the cache as it was sent
      const made = row('srv-2', 'ASR');
      logDailyPrayer.onSuccess!(made, blind, { clientId: 'local-2', queryClient: qc, existing: false });
      expect(qc.getQueryData<Paginated<DailyPrayerLog>>(trackingPrayerKeys.daily('2026-12-14'))!.items).toEqual([there]);
    });
  });

  it('any other refusal drops the write', async () => {
    const res = await logDailyPrayer.onConflict!(new ApiError(422, 'VALIDATION_ERROR', 'Too old'), { request: logDailyPrayer.request(vars, ctx), vars });
    expect(res).toBeNull();
  });

  it('a failed lookup throws, so the outbox keeps the log', async () => {
    jest.spyOn(trackingPrayersApi, 'daily').mockRejectedValue(new ApiError(0, 'NETWORK_ERROR', 'offline'));
    await expect(
      logDailyPrayer.onConflict!(new ApiError(409, 'PRAYER_ALREADY_LOGGED', ''), { request: logDailyPrayer.request(vars, ctx), vars })
    ).rejects.toBeInstanceOf(ApiError);
  });
});

describe('updateDailyPrayer and clearDailyPrayer', () => {
  it('PUT changes only the fields sent; clearing a place sets it to null', () => {
    const [onSummary] = updateDailyPrayer.optimistic!;
    const before = [row('a', 'ASR', { prayerLocationId: 'home', prayerLocation: { id: 'home', name: 'Home' }, khushuRating: 3, notes: 'n' })];
    const next = onSummary!.update(
      summary(before),
      { date: '2026-12-14', id: 'a', body: { prayerStatusId: 's-missed', prayerLocationId: null, khushuRating: null }, statusName: 'MISSED' },
      ctx
    ) as DaySummary;
    expect(next.dailyPrayers[0]).toMatchObject({
      prayerStatusId: 's-missed',
      prayerStatus: { id: 's-missed', name: 'MISSED' },
      prayerLocationId: null,
      prayerLocation: null,
      khushuRating: null,
      notes: 'n',
    });
    expect(updateDailyPrayer.request({ date: '2026-12-14', id: 'a', body: { notes: null } }, ctx)).toEqual({
      method: 'PUT',
      path: '/tracking/prayers/daily/a',
      body: { notes: null },
    });
  });

  it('DELETE removes the row from both caches', () => {
    const [onSummary, onList] = clearDailyPrayer.optimistic!;
    const v = { date: '2026-12-14', id: 'a' };
    expect((onSummary!.update(summary([row('a', 'ASR')]), v, ctx) as DaySummary).dailyPrayers).toEqual([]);
    expect((onList!.update(page([row('a', 'ASR'), row('b', 'ISHA')]), v, ctx) as Paginated<DailyPrayerLog>).items.map((r) => r.id)).toEqual(['b']);
    expect(clearDailyPrayer.request(v, ctx)).toEqual({ method: 'DELETE', path: '/tracking/prayers/daily/a' });
  });

  it('every write refreshes the day summaries and that day’s list', () => {
    expect(logDailyPrayer.invalidate!(vars)).toEqual([
      ['tracking', 'summary'],
      ['prayers', 'daily', '2026-12-14'],
    ]);
  });
});

describe('addPrayerLocation (TD-Add-place)', () => {
  it('POSTs the name and adds it to the list once', () => {
    expect(addPrayerLocation.request({ name: 'Office' }, ctx)).toMatchObject({ method: 'POST', path: '/customization/prayer-locations', body: { name: 'Office' } });
    const [list] = addPrayerLocation.optimistic!;
    const once = list!.update([{ id: 'h', name: 'Home' }], { name: 'Office' }, ctx);
    expect(list!.update(once, { name: 'Office' }, ctx)).toEqual([
      { id: 'h', name: 'Home' },
      { id: 'local-1', name: 'Office', isDefault: false },
    ]);
  });

  // B1: a 409 on the name must never drop the logs queued with the new place's local id
  const conflict = new ApiError(409, 'OPERATIONAL_ERROR', 'An item with this name already exists');
  const add = (name: string) => ({ request: addPrayerLocation.request({ name }, ctx), vars: { name } });

  it('409 for a place they archived: unarchives it (its answer is the row whose id the logs take)', async () => {
    const lookup = jest
      .spyOn(trackingPrayersApi, 'locations')
      .mockResolvedValue([{ id: 'p-home', name: 'Home', isDefault: true }, { id: 'srv-work', name: 'Work', isDefault: false, archivedAt: '2026-11-01T00:00:00.000Z' }]);
    const res = await addPrayerLocation.onConflict!(conflict, add('work'));
    expect(lookup).toHaveBeenCalledWith(true);
    expect(res).toEqual({ method: 'POST', path: '/customization/prayer-locations/srv-work/unarchive' });
  });

  it('409 for a built-in place (or one added on another device): resolves to that place', async () => {
    const masjid = { id: 'p-masjid', name: 'Masjid', isDefault: true };
    jest.spyOn(trackingPrayersApi, 'locations').mockResolvedValue([{ id: 'p-home', name: 'Home', isDefault: true }, masjid]);
    expect(await addPrayerLocation.onConflict!(conflict, add(' MASJID '))).toEqual({ resolved: true, data: masjid });
  });

  it('409 with no place of that name any more: sends the create again (a second refusal drops it)', async () => {
    jest.spyOn(trackingPrayersApi, 'locations').mockResolvedValue([]);
    expect(await addPrayerLocation.onConflict!(conflict, add('Garden'))).toEqual({
      method: 'POST',
      path: '/customization/prayer-locations',
      body: { name: 'Garden' },
    });
  });

  it('a failed lookup throws, so the outbox keeps the place and its logs', async () => {
    jest.spyOn(trackingPrayersApi, 'locations').mockRejectedValue(new ApiError(0, 'NETWORK_ERROR', 'offline'));
    await expect(addPrayerLocation.onConflict!(conflict, add('Work'))).rejects.toBeInstanceOf(ApiError);
  });

  // Note 1 (rereview-m12): names match as the backend matches them, whatever the device's locale
  describe('on a Turkish-locale device', () => {
    beforeEach(() => {
      const turkish = String.prototype.toLocaleLowerCase;
      jest.spyOn(String.prototype, 'toLocaleLowerCase').mockImplementation(function (this: string) {
        return turkish.call(this, 'tr-TR');
      });
    });

    it('"Iqra" and "iqra" are the same name, as on the server; spaces are trimmed and collapsed', () => {
      expect(sameName('Iqra', 'iqra')).toBe(true);
      expect(sameName('  Iqra   centre ', 'iqra centre')).toBe(true);
      expect(placeNameKey(' Masjid  Al  Noor ')).toBe('masjid al noor');
    });

    it('409: finds the place named "Iqra" for "iqra" (no resend that would drop the place and its log)', async () => {
      const iqra = { id: 'srv-iqra', name: 'Iqra', isDefault: false };
      jest.spyOn(trackingPrayersApi, 'locations').mockResolvedValue([iqra]);
      expect(await addPrayerLocation.onConflict!(conflict, add('iqra'))).toEqual({ resolved: true, data: iqra });
    });
  });

  it('other refusals (422) drop it', async () => {
    expect(await addPrayerLocation.onConflict!(new ApiError(422, 'VALIDATION_ERROR', 'x'), add('W'))).toBeNull();
  });
});
