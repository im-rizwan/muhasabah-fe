/**
 * B2 (rereview-m12): a prayer tapped while the day's logs weren't known
 * (offline on a cold start, a day summary that failed, a new day past
 * midnight offline) is a "blind" log. If the prayer turns out to be logged
 * already, here earlier or on another device, the log already there is kept:
 * no PUT over it, and the tap's Undo never deletes it. Today's real write
 * definitions, the real outbox, and a fake of the backend's daily prayer
 * endpoints (one log per slot and day, 409 PRAYER_ALREADY_LOGGED).
 */
import { QueryClient } from '@tanstack/react-query';
import { ApiError } from '@/api/errors';
import { trackingPrayerKeys, trackingPrayersApi, type DailyPrayerLog, type Paginated } from '@/api/tracking-prayers';
import { trackingSummaryKeys, type DaySummary } from '@/api/tracking-summary';
import { memoryStorage } from '@/services/kv-storage';
import { Outbox } from '@/sync/outbox';
import type { OutboxRequest } from '@/sync/types';
import { clearDailyPrayer, logDailyPrayer, updateDailyPrayer, type LogPrayerVars } from '../mutations';
import { slotOf } from '../prayers';

jest.mock('@/services/kv-storage', () => {
  const actual = jest.requireActual('@/services/kv-storage');
  return { ...actual, createKeyValueStorage: () => actual.memoryStorage() };
});
jest.mock('expo-font', () => ({ useFonts: () => [true, null], isLoaded: () => true, loadAsync: jest.fn() }));

const DAY = '2026-12-14';

function backend() {
  let next = 1;
  const logs: DailyPrayerLog[] = [];
  return {
    logs,
    /** Logged on another device, before this one could see it. */
    seed(prayerName: DailyPrayerLog['prayerName'], prayerStatusId: string) {
      const row: DailyPrayerLog = { id: `srv-${next++}`, prayerName, prayerStatusId, date: `${DAY}T00:00:00.000Z` };
      logs.push(row);
      return row;
    },
    async write(req: OutboxRequest): Promise<unknown> {
      if (req.method === 'POST' && req.path === '/tracking/prayers/daily') {
        const body = req.body as { prayerName: DailyPrayerLog['prayerName']; prayerStatusId: string; date: string };
        if (Object.keys(body).some((k) => !['prayerName', 'prayerStatusId', 'date', 'prayerLocationId', 'khushuRating', 'notes'].includes(k))) {
          throw new ApiError(400, 'VALIDATION_ERROR', 'Unknown field');
        }
        if (logs.some((l) => slotOf(l.prayerName) === slotOf(body.prayerName))) throw new ApiError(409, 'PRAYER_ALREADY_LOGGED', 'Already logged');
        const row: DailyPrayerLog = { id: `srv-${next++}`, prayerName: body.prayerName, prayerStatusId: body.prayerStatusId, date: `${body.date}T00:00:00.000Z` };
        logs.push(row);
        return row;
      }
      const one = req.path.match(/^\/tracking\/prayers\/daily\/([^/]+)$/);
      const row = one ? logs.find((l) => l.id === one[1]) : undefined;
      if (one && !row) throw new ApiError(404, 'NOT_FOUND', 'Not found');
      if (req.method === 'PUT' && row) {
        Object.assign(row, req.body);
        return row;
      }
      if (req.method === 'DELETE' && row) {
        logs.splice(logs.indexOf(row), 1);
        return null;
      }
      throw new Error(`unexpected ${req.method} ${req.path}`);
    },
  };
}

function setup({ hold = false } = {}) {
  const server = backend();
  let online = false;
  jest.spyOn(trackingPrayersApi, 'daily').mockImplementation(async () => {
    if (!online) throw new ApiError(0, 'NETWORK_ERROR', 'Network Error');
    return { items: server.logs.map((l) => ({ ...l })), total: server.logs.length, page: 1, totalPages: 1, limit: 100 };
  });
  const sent: string[] = [];
  const held: (() => void)[] = [];
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  const outbox = new Outbox({
    storage: memoryStorage(),
    queryClient,
    canSend: () => online,
    setTimer: () => null,
    clearTimer: () => undefined,
    send: async (req) => {
      if (!online) throw new ApiError(0, 'NETWORK_ERROR', 'Network Error');
      sent.push(`${req.method} ${req.path}`);
      if (hold) await new Promise<void>((resolve) => held.push(resolve));
      return server.write(req);
    },
  });
  outbox.attach('u1');
  const settle = async () => {
    for (let i = 0; i < 20; i++) await new Promise((r) => setTimeout(r, 0));
  };
  return {
    server,
    outbox,
    queryClient,
    sent,
    held,
    settle,
    goOnline: async () => {
      online = true;
      void outbox.retry();
      await settle();
    },
  };
}

const tap = (prayerName: DailyPrayerLog['prayerName'], blind: boolean): LogPrayerVars => ({
  date: DAY,
  prayerName,
  prayerStatusId: 's-on',
  statusName: 'PRAYED_ON_TIME',
  ...(blind ? { blind: true } : {}),
});

beforeAll(() => jest.spyOn(console, 'warn').mockImplementation(() => undefined));
afterEach(() => jest.restoreAllMocks());

it('blind tap over a prayer logged elsewhere: the log already there is kept, no PUT over it', async () => {
  const t = setup();
  const there = t.server.seed('FAJR', 's-late');
  t.outbox.enqueue(logDailyPrayer, tap('FAJR', true));
  await t.goOnline();
  expect(t.sent).toEqual(['POST /tracking/prayers/daily']);
  expect(t.server.logs).toEqual([{ ...there, prayerStatusId: 's-late' }]);
  expect(t.outbox.pendingCount).toBe(0);
});

it('blind tap: once the day loads, the cache shows the server’s log, not the tap', async () => {
  const t = setup();
  t.server.seed('FAJR', 's-late');
  const summary = { date: DAY, dailyPrayers: [] } as unknown as DaySummary;
  t.queryClient.setQueryData(trackingSummaryKeys.day(DAY), summary);
  t.queryClient.setQueryData(trackingPrayerKeys.daily(DAY), { items: [], total: 0, page: 1, totalPages: 1, limit: 100 });
  t.outbox.enqueue(logDailyPrayer, tap('FAJR', true));
  expect(t.queryClient.getQueryData<DaySummary>(trackingSummaryKeys.day(DAY))!.dailyPrayers[0]!.prayerStatusId).toBe('s-on');
  await t.goOnline();
  expect(t.queryClient.getQueryData<DaySummary>(trackingSummaryKeys.day(DAY))!.dailyPrayers.map((l) => [l.id, l.prayerStatusId])).toEqual([['srv-1', 's-late']]);
  expect(t.queryClient.getQueryData<Paginated<DailyPrayerLog>>(trackingPrayerKeys.daily(DAY))!.items.map((l) => [l.id, l.prayerStatusId])).toEqual([['srv-1', 's-late']]);
});

it('blind tap kept as the log already there: its Undo afterwards deletes nothing', async () => {
  const t = setup();
  t.server.seed('ASR', 's-late');
  const { clientId } = t.outbox.enqueue(logDailyPrayer, tap('ASR', true));
  await t.goOnline();
  t.outbox.enqueue(clearDailyPrayer, { date: DAY, id: clientId });
  await t.settle();
  expect(t.sent).toEqual(['POST /tracking/prayers/daily']);
  expect(t.server.logs.map((l) => [l.prayerName, l.prayerStatusId])).toEqual([['ASR', 's-late']]);
});

it('blind tap kept as the log already there: an Undo pressed while it was being sent deletes nothing', async () => {
  const t = setup({ hold: true });
  t.server.seed('ASR', 's-late');
  const { clientId } = t.outbox.enqueue(logDailyPrayer, tap('ASR', true));
  await t.goOnline();
  // In flight: the Undo can't cancel it, so it is queued behind it
  t.outbox.enqueue(clearDailyPrayer, { date: DAY, id: clientId });
  expect(t.outbox.pendingCount).toBe(2);
  t.held.shift()!();
  await t.settle();
  expect(t.sent).toEqual(['POST /tracking/prayers/daily']);
  expect(t.server.logs.map((l) => [l.prayerName, l.prayerStatusId])).toEqual([['ASR', 's-late']]);
  expect(t.outbox.pendingCount).toBe(0);
});

it('blind tap on a prayer not logged yet: saved, and its Undo deletes it', async () => {
  const t = setup();
  const { clientId } = t.outbox.enqueue(logDailyPrayer, tap('ISHA', true));
  await t.goOnline();
  expect(t.server.logs.map((l) => [l.prayerName, l.prayerStatusId])).toEqual([['ISHA', 's-on']]);
  t.outbox.enqueue(clearDailyPrayer, { date: DAY, id: clientId });
  await t.settle();
  expect(t.sent.at(-1)).toBe('DELETE /tracking/prayers/daily/srv-1');
  expect(t.server.logs).toEqual([]);
});

it('a tap made while the day was known keeps the current behaviour: the 409 becomes a PUT', async () => {
  const t = setup();
  t.server.seed('FAJR', 's-late');
  t.outbox.enqueue(logDailyPrayer, tap('FAJR', false));
  await t.goOnline();
  expect(t.sent).toEqual(['POST /tracking/prayers/daily', 'PUT /tracking/prayers/daily/srv-1']);
  expect(t.server.logs.map((l) => [l.prayerName, l.prayerStatusId])).toEqual([['FAJR', 's-on']]);
});

// rereview2-m12 note 1: a change of a blind log, made before it synced, never overwrites the log already there
it('blind tap, then a change of status and its Undo, all offline: the log already there is kept', async () => {
  const t = setup();
  t.server.seed('FAJR', 's-qada'); // logged on another device as Made up
  const summary = { date: DAY, dailyPrayers: [] } as unknown as DaySummary;
  t.queryClient.setQueryData(trackingSummaryKeys.day(DAY), summary);
  const { clientId } = t.outbox.enqueue(logDailyPrayer, tap('FAJR', true)); // blind "Prayed"
  t.outbox.enqueue(updateDailyPrayer, { date: DAY, id: clientId, body: { prayerStatusId: 's-late' }, statusName: 'PRAYED_LATE' });
  t.outbox.enqueue(updateDailyPrayer, { date: DAY, id: clientId, body: { prayerStatusId: 's-on' }, statusName: 'PRAYED_ON_TIME' }); // Undo of the change
  await t.goOnline();
  expect(t.sent).toEqual(['POST /tracking/prayers/daily']);
  expect(t.server.logs.map((l) => [l.id, l.prayerName, l.prayerStatusId])).toEqual([['srv-1', 'FAJR', 's-qada']]);
  expect(t.outbox.pendingCount).toBe(0);
  // The screen shows the server's log
  expect(t.queryClient.getQueryData<DaySummary>(trackingSummaryKeys.day(DAY))!.dailyPrayers.map((l) => [l.id, l.prayerStatusId])).toEqual([['srv-1', 's-qada']]);
});

it('blind tap kept as the log already there: an Undo of a change made before it synced, pressed afterwards, changes nothing', async () => {
  const t = setup();
  t.server.seed('FAJR', 's-qada');
  const { clientId } = t.outbox.enqueue(logDailyPrayer, tap('FAJR', true));
  t.outbox.enqueue(updateDailyPrayer, { date: DAY, id: clientId, body: { prayerStatusId: 's-late' }, statusName: 'PRAYED_LATE' });
  await t.goOnline();
  // The change's toast is still up: its Undo goes to the local id
  t.outbox.enqueue(updateDailyPrayer, { date: DAY, id: clientId, body: { prayerStatusId: 's-on' }, statusName: 'PRAYED_ON_TIME' });
  await t.settle();
  expect(t.sent).toEqual(['POST /tracking/prayers/daily']);
  expect(t.server.logs.map((l) => [l.prayerName, l.prayerStatusId])).toEqual([['FAJR', 's-qada']]);
  // A change made on the server's log, as the screen shows it, goes
  t.outbox.enqueue(updateDailyPrayer, { date: DAY, id: 'srv-1', body: { prayerStatusId: 's-late' }, statusName: 'PRAYED_LATE' });
  await t.settle();
  expect(t.sent.at(-1)).toBe('PUT /tracking/prayers/daily/srv-1');
  expect(t.server.logs.map((l) => [l.prayerName, l.prayerStatusId])).toEqual([['FAJR', 's-late']]);
});

it('a blind tap on a prayer not logged yet keeps its changes: they go to the log it made', async () => {
  const t = setup();
  const { clientId } = t.outbox.enqueue(logDailyPrayer, tap('FAJR', true));
  t.outbox.enqueue(updateDailyPrayer, { date: DAY, id: clientId, body: { prayerStatusId: 's-late' }, statusName: 'PRAYED_LATE' });
  await t.goOnline();
  expect(t.sent).toEqual(['POST /tracking/prayers/daily', 'PUT /tracking/prayers/daily/srv-1']);
  expect(t.server.logs.map((l) => [l.prayerName, l.prayerStatusId])).toEqual([['FAJR', 's-late']]);
});
