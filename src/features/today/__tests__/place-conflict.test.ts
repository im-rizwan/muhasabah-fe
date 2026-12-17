/**
 * B1 (review-m12): adding a place whose name is taken must not throw away the
 * prayer log queued with the new place's local id. Today's real write
 * definitions, the real outbox, and a fake of the backend's prayer-location
 * and daily-prayer endpoints (track-your-life customization and tracking
 * modules: names unique per person ignoring case, built-ins included, archived
 * included; POST /{id}/unarchive brings an archived place back).
 */
import { QueryClient } from '@tanstack/react-query';
import { ApiError } from '@/api/errors';
import { trackingPrayersApi, type PrayerLocation } from '@/api/tracking-prayers';
import { memoryStorage } from '@/services/kv-storage';
import { Outbox } from '@/sync/outbox';
import type { OutboxRequest } from '@/sync/types';
import { addPrayerLocation, logDailyPrayer, type LogPrayerVars } from '../mutations';

jest.mock('@/services/kv-storage', () => {
  const actual = jest.requireActual('@/services/kv-storage');
  return { ...actual, createKeyValueStorage: () => actual.memoryStorage() };
});
jest.mock('expo-font', () => ({ useFonts: () => [true, null], isLoaded: () => true, loadAsync: jest.fn() }));

interface Place extends PrayerLocation {
  archivedAt: string | null;
}

function backend() {
  let next = 1;
  const places: Place[] = [
    { id: 'p-home', name: 'Home', isDefault: true, userId: null, archivedAt: null },
    { id: 'p-masjid', name: 'Masjid', isDefault: true, userId: null, archivedAt: null },
    { id: 'srv-work', name: 'Work', isDefault: false, userId: 'u1', archivedAt: '2026-11-01T00:00:00.000Z' },
  ];
  const logs: Record<string, unknown>[] = [];
  const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
  return {
    places,
    logs,
    list: (includeArchived: boolean) => places.filter((p) => includeArchived || !p.archivedAt),
    async write(req: OutboxRequest): Promise<unknown> {
      if (req.method === 'POST' && req.path === '/customization/prayer-locations') {
        const { name } = req.body as { name: string };
        const clash = places.find((p) => same(p.name, name));
        if (clash) throw new ApiError(409, 'OPERATIONAL_ERROR', 'An item with this name already exists');
        const place: Place = { id: `srv-${next++}`, name, isDefault: false, userId: 'u1', archivedAt: null };
        places.push(place);
        return place;
      }
      const unarchive = req.path.match(/^\/customization\/prayer-locations\/([^/]+)\/unarchive$/);
      if (req.method === 'POST' && unarchive) {
        const place = places.find((p) => p.id === unarchive[1] && !p.isDefault);
        if (!place) throw new ApiError(404, 'NOT_FOUND', 'Prayer location not found');
        place.archivedAt = null;
        return place;
      }
      if (req.method === 'POST' && req.path === '/tracking/prayers/daily') {
        const body = req.body as { prayerLocationId?: string };
        // assertNotArchived: a new log can't use an archived place, nor one that doesn't exist
        const place = body.prayerLocationId ? places.find((p) => p.id === body.prayerLocationId) : undefined;
        if (body.prayerLocationId && (!place || place.archivedAt)) throw new ApiError(422, 'VALIDATION_ERROR', 'Invalid prayer location');
        const row = { id: `log-${next++}`, ...body };
        logs.push(row);
        return row;
      }
      throw new Error(`unexpected ${req.method} ${req.path}`);
    },
  };
}

function setup() {
  const server = backend();
  let online = false;
  jest.spyOn(trackingPrayersApi, 'locations').mockImplementation(async (includeArchived = false) => {
    if (!online) throw new ApiError(0, 'NETWORK_ERROR', 'Network Error');
    return server.list(includeArchived);
  });
  const sent: string[] = [];
  const outbox = new Outbox({
    storage: memoryStorage(),
    queryClient: new QueryClient({ defaultOptions: { queries: { retry: false } } }),
    canSend: () => online,
    setTimer: () => null,
    clearTimer: () => undefined,
    send: async (req) => {
      if (!online) throw new ApiError(0, 'NETWORK_ERROR', 'Network Error');
      sent.push(`${req.method} ${req.path}`);
      return server.write(req);
    },
  });
  const rejected: string[] = [];
  outbox.subscribe((e) => {
    if (e.type === 'rejected') rejected.push(e.entry.kind);
  });
  outbox.attach('u1');
  return {
    server,
    outbox,
    sent,
    rejected,
    goOnline: async () => {
      online = true;
      await outbox.retry();
      for (let i = 0; i < 10; i++) await new Promise((r) => setTimeout(r, 0));
    },
  };
}

/** Add a place, then log Fajr with it, both while offline (TD-Add-place → Done). */
function addAndLog(t: ReturnType<typeof setup>, name: string) {
  const { clientId } = t.outbox.enqueue(addPrayerLocation, { name });
  const vars: LogPrayerVars = {
    date: '2026-12-14',
    prayerName: 'FAJR',
    prayerStatusId: 's-on',
    statusName: 'PRAYED_ON_TIME',
    prayerLocationId: clientId,
    location: { id: clientId, name },
  };
  t.outbox.enqueue(logDailyPrayer, vars);
  expect(t.outbox.pendingCount).toBe(2);
}

beforeAll(() => jest.spyOn(console, 'warn').mockImplementation(() => undefined));
afterEach(() => jest.restoreAllMocks());

it('a place they once archived: it is unarchived and the Fajr log is saved with it', async () => {
  const t = setup();
  addAndLog(t, 'work');
  await t.goOnline();
  expect(t.sent).toEqual([
    'POST /customization/prayer-locations',
    'POST /customization/prayer-locations/srv-work/unarchive',
    'POST /tracking/prayers/daily',
  ]);
  expect(t.server.places.find((p) => p.id === 'srv-work')?.archivedAt).toBeNull();
  expect(t.server.logs).toEqual([expect.objectContaining({ prayerName: 'FAJR', prayerLocationId: 'srv-work' })]);
  expect(t.rejected).toEqual([]);
  expect(t.outbox.pendingCount).toBe(0);
});

it('a built-in place (the list never loaded): the log is saved with the built-in place', async () => {
  const t = setup();
  addAndLog(t, 'Masjid');
  await t.goOnline();
  expect(t.sent).toEqual(['POST /customization/prayer-locations', 'POST /tracking/prayers/daily']);
  expect(t.server.logs).toEqual([expect.objectContaining({ prayerName: 'FAJR', prayerLocationId: 'p-masjid' })]);
  expect(t.server.places.filter((p) => p.name.toLowerCase() === 'masjid')).toHaveLength(1);
  expect(t.rejected).toEqual([]);
  expect(t.outbox.pendingCount).toBe(0);
});

it('a new name: created, and the log takes its id', async () => {
  const t = setup();
  addAndLog(t, 'Garden');
  await t.goOnline();
  const garden = t.server.places.find((p) => p.name === 'Garden')!;
  expect(t.server.logs).toEqual([expect.objectContaining({ prayerLocationId: garden.id })]);
  expect(t.rejected).toEqual([]);
});
