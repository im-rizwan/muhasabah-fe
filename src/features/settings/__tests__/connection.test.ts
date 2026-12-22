import { AxiosError, type AxiosAdapter } from 'axios';
import { __setAdapterForTests } from '@/api/client';
import { ApiError } from '@/api/errors';
import { healthApi, partStatusOf } from '@/api/health';
import { __resetWakeForTests } from '@/api/wake';
import { outbox } from '@/sync';
import { markReachable } from '@/sync/connection';
import {
  __resetConnectionCheckForTests,
  checkConnectionNow,
  connectionSummary,
  connectionView,
  entries,
  noteOffline,
  syncedWhen,
  useConnectionCheck,
  type ConnectionCheck,
  type ConnectionInput,
} from '../connection';

jest.mock('expo-font', () => ({ useFonts: () => [true, null], isLoaded: () => true, loadAsync: jest.fn() }));
jest.mock('@/services/secure-storage', () => ({
  secureStorage: { get: async () => null, set: async () => undefined, remove: async () => undefined },
}));
jest.mock('@/services/kv-storage', () => {
  const actual = jest.requireActual('@/services/kv-storage');
  return { ...actual, createKeyValueStorage: () => actual.memoryStorage() };
});

// 14 December, 16:42 on the device's clock
const NOW = new Date(2026, 11, 14, 16, 42).getTime();
const at = (h: number, m: number, day = 14) => new Date(2026, 11, day, h, m).getTime();

const allWell: ConnectionCheck = { checking: false, server: 'working', data: 'working', serverDownSince: null, dataDownSince: null };
const sync = (patch: Partial<ConnectionInput['sync']> = {}): ConnectionInput['sync'] => ({
  state: 'online',
  pendingCount: 0,
  needsAttention: 0,
  lastSyncedAt: at(16, 42),
  storedOnDevice: true,
  ...patch,
});
const view = (check: Partial<ConnectionCheck>, s: Partial<ConnectionInput['sync']> = {}, waking = false) =>
  connectionView({ check: { ...allWell, ...check }, sync: sync(s), waking, now: NOW + 5 * 60_000 });

describe('what Connection says', () => {
  it('SV-Status: everything synced, both parts working', () => {
    const v = view({});
    expect(v.headline).toEqual({
      kind: 'card',
      title: 'Everything is synced',
      body: 'Last synced at 16:42 today. What you log is saved on this device first, then sent to your account.',
    });
    expect(v.server).toEqual({ icon: 'check', value: 'Working' });
    expect(v.data).toEqual({ icon: 'check', value: 'Working' });
    expect(v.memoryOnly).toBe(false);
  });

  it('SV-Synced: just now', () => {
    const v = connectionView({ check: allWell, sync: sync({ lastSyncedAt: NOW }), waking: false, now: NOW + 20_000 });
    expect(v.headline).toMatchObject({ body: 'Last synced just now. What you log is saved on this device first, then sent to your account.' });
  });

  it('nothing ever sent from this phone: no time to give', () => {
    expect(view({}, { lastSyncedAt: null }).headline).toMatchObject({ title: 'Everything is synced', body: 'What you log is saved on this device first, then sent to your account.' });
  });

  it('SV-Database-down: the saved data can’t be reached, with entries waiting', () => {
    const v = view({ data: 'down', dataDownSince: at(16, 50) }, { pendingCount: 3, state: 'error' });
    expect(v.headline).toEqual({
      kind: 'notice',
      icon: 'alert',
      title: '3 entries waiting to sync',
      body: 'Your saved data can’t be reached right now. Your entries are safe on this device, and they’ll go up by themselves when it’s back.',
    });
    expect(v.server).toEqual({ icon: 'check', value: 'Working' });
    expect(v.data).toEqual({ icon: 'clock', value: 'Waiting', subtitle: 'Not reachable since 16:50' });
  });

  it('the saved data down with nothing waiting', () => {
    expect(view({ data: 'down', dataDownSince: at(16, 50) }).headline).toMatchObject({ kind: 'notice', title: 'Your saved data can’t be reached right now' });
  });

  it('the server can’t be reached (offline): both rows wait, entries are safe', () => {
    const v = view({ server: 'unreachable', data: null, serverDownSince: at(16, 30) }, { pendingCount: 1, state: 'offline' });
    expect(v.headline).toMatchObject({ kind: 'notice', title: '1 entry waiting to sync', body: expect.stringContaining('Your entries are safe on this device') });
    expect(v.server).toEqual({ icon: 'clock', value: 'Waiting', subtitle: 'Not reachable since 16:30' });
    expect(v.data).toEqual({ icon: 'clock', value: 'Waiting' });
  });

  it('going offline after a good check reads as offline', () => {
    expect(view({}, { state: 'offline' }).server).toMatchObject({ value: 'Waiting' });
  });

  it('a server waking from its rest is calm: waking up, never an error', () => {
    const v = view({ server: 'waking', data: null }, { pendingCount: 2 });
    expect(v.headline).toMatchObject({ kind: 'notice', icon: 'clock', title: '2 entries waiting to sync', body: expect.stringContaining('starting after a rest') });
    expect(v.server).toEqual({ icon: 'clock', value: 'Waking up', subtitle: 'This can take up to a minute.' });
    expect(view({ server: 'waking', data: null }).headline).toMatchObject({ title: 'Waking things up' });
    // A request waiting on the server to start counts, whatever the last check found
    expect(view({}, {}, true).server).toMatchObject({ value: 'Waking up' });
  });

  it('before the first answer: checking, from what the sync status knows', () => {
    const v = view({ checking: true, server: null, data: null });
    expect(v.server).toEqual({ icon: 'clock', value: 'Checking' });
    expect(v.data).toEqual({ icon: 'clock', value: 'Checking' });
    expect(v.headline).toMatchObject({ title: 'Everything is synced' });
  });

  it('entries going up, and entries the server failed again and again', () => {
    expect(view({}, { pendingCount: 2, state: 'syncing' }).headline).toMatchObject({ kind: 'card', title: 'Syncing 2 entries' });
    expect(view({}, { pendingCount: 2, needsAttention: 2, state: 'error' }).headline).toMatchObject({ kind: 'notice', title: '2 entries waiting to sync' });
    // A send failed and waits to try again, nothing parked yet: waiting, not going up right now
    expect(view({}, { pendingCount: 2, needsAttention: 0, state: 'error' }).headline).toMatchObject({ kind: 'notice', title: '2 entries waiting to sync' });
  });

  it('the Settings row and the screen say the same thing in every sync state', () => {
    const states = ['online', 'syncing', 'error'] as const;
    for (const state of states) {
      for (const needsAttention of [0, 2]) {
        const s = { state, pendingCount: 2, needsAttention };
        const row = connectionSummary(s);
        const headline = view({}, s).headline;
        if (row.startsWith('Syncing')) expect(headline).toMatchObject({ kind: 'card', title: row });
        else expect(headline).toMatchObject({ kind: 'notice', title: row });
      }
    }
  });

  it('warns when waiting entries are only in memory', () => {
    expect(view({}, { pendingCount: 1, storedOnDevice: false }).memoryOnly).toBe(true);
    expect(view({}, { pendingCount: 0, storedOnDevice: false }).memoryOnly).toBe(false);
  });

  it('counts entries', () => {
    expect(entries(1)).toBe('1 entry');
    expect(entries(3)).toBe('3 entries');
  });

  it('says when, in the device’s clock', () => {
    expect(syncedWhen(at(16, 42), at(16, 42) + 59_000)).toBe('just now');
    expect(syncedWhen(at(9, 5), NOW)).toBe('at 9:05 today');
    expect(syncedWhen(at(21, 5, 13), NOW)).toBe('yesterday at 21:05');
    expect(syncedWhen(at(9, 30, 10), NOW)).toBe('on 10 December at 9:30');
  });

  it('sums it up for the Settings row (ST-Settings: "Everything synced")', () => {
    expect(connectionSummary({ state: 'online', pendingCount: 0, needsAttention: 0 })).toBe('Everything synced');
    expect(connectionSummary({ state: 'offline', pendingCount: 0, needsAttention: 0 })).toBe('Offline · nothing waiting to sync');
    expect(connectionSummary({ state: 'offline', pendingCount: 3, needsAttention: 0 })).toBe('3 entries waiting to sync');
    expect(connectionSummary({ state: 'error', pendingCount: 1, needsAttention: 1 })).toBe('1 entry waiting to sync');
    expect(connectionSummary({ state: 'syncing', pendingCount: 2, needsAttention: 0 })).toBe('Syncing 2 entries');
  });
});

describe('reading a failed check', () => {
  it('tells waking, no answer and a part that answered but isn’t working apart', () => {
    expect(partStatusOf(new ApiError(503, 'SERVER_WAKING', 'starting'))).toBe('waking');
    expect(partStatusOf(new ApiError(0, 'NETWORK_ERROR', 'offline'))).toBe('unreachable');
    expect(partStatusOf(new ApiError(0, 'TIMEOUT', 'slow'))).toBe('unreachable');
    expect(partStatusOf(new ApiError(503, 'OPERATIONAL_ERROR', 'down'))).toBe('down');
    expect(partStatusOf(new Error('?'))).toBe('down');
  });
});

describe('checking against the API (through the app’s client)', () => {
  type Reply = { status: number; data: unknown } | 'offline';
  /** Answers each request with the next reply queued for its path. */
  function replies(byPath: Record<string, Reply[]>): AxiosAdapter {
    return async (config) => {
      const next = byPath[config.url!]!.shift()!;
      if (next === 'offline') throw new AxiosError('Network Error', 'ERR_NETWORK', config);
      const response = { status: next.status, statusText: '', data: next.data, headers: { 'content-type': 'application/json' }, config };
      if (next.status >= 400) throw new AxiosError('fail', undefined, config, undefined, response);
      return response;
    };
  }
  const ok = { status: 200, data: { status: 'ok', timestamp: '2026-12-14T11:12:00.000Z', uptime: 12 } };
  const dbOk = { status: 200, data: { status: 'ok', database: 'connected', timestamp: '2026-12-14T11:12:00.000Z' } };
  // health.controller.ts: a raw body, no error envelope
  const dbDown = { status: 503, data: { status: 'error', database: 'disconnected', timestamp: '2026-12-14T11:12:00.000Z' } };

  beforeEach(() => {
    __resetConnectionCheckForTests();
    __resetWakeForTests({ answeredAt: Date.now() }); // awake
  });
  afterEach(() => {
    markReachable();
    outbox.clear();
    jest.restoreAllMocks();
  });

  it('both working: sends what is waiting, parked writes included', async () => {
    const retry = jest.spyOn(outbox, 'retry').mockResolvedValue(undefined as never);
    __setAdapterForTests(replies({ '/health': [ok], '/health/db': [dbOk] }));
    const run = checkConnectionNow();
    expect(useConnectionCheck.getState().checking).toBe(true);
    await run;
    expect(useConnectionCheck.getState()).toMatchObject({ checking: false, server: 'working', data: 'working', serverDownSince: null, dataDownSince: null });
    expect(retry).toHaveBeenCalledWith({ parked: true });
  });

  it('a server asleep on Render: its proxy’s 503 is waited out, and the check reads working', async () => {
    jest.spyOn(outbox, 'retry').mockResolvedValue(undefined as never);
    __resetWakeForTests(); // asleep
    const proxy = { status: 503, data: '' };
    // The check, the client's ping while it starts, the check sent once more; then the data
    __setAdapterForTests(replies({ '/health': [proxy, ok, ok], '/health/db': [dbOk] }));
    await checkConnectionNow();
    expect(useConnectionCheck.getState()).toMatchObject({ server: 'working', data: 'working' });
  });

  it('/health/db’s 503 from an awake server: the saved data is down, since the first time it was seen', async () => {
    jest.spyOn(outbox, 'retry').mockResolvedValue(undefined as never);
    __setAdapterForTests(replies({ '/health': [ok, ok], '/health/db': [dbDown, dbDown] }));
    await expect(healthApi.server()).resolves.toMatchObject({ status: 'ok' });
    __setAdapterForTests(replies({ '/health': [ok, ok], '/health/db': [dbDown, dbDown] }));
    await checkConnectionNow(() => at(16, 50));
    expect(useConnectionCheck.getState()).toMatchObject({ server: 'working', data: 'down', dataDownSince: at(16, 50) });
    await checkConnectionNow(() => at(16, 55));
    expect(useConnectionCheck.getState().dataDownSince).toBe(at(16, 50));
  });

  it('no answer: the server can’t be reached and the data isn’t asked; nothing is sent', async () => {
    const retry = jest.spyOn(outbox, 'retry').mockResolvedValue(undefined as never);
    __setAdapterForTests(replies({ '/health': ['offline'] }));
    await checkConnectionNow(() => at(16, 30));
    expect(useConnectionCheck.getState()).toMatchObject({ server: 'unreachable', data: null, serverDownSince: at(16, 30) });
    expect(retry).not.toHaveBeenCalled();
  });

  it('one check at a time: a second press joins the one running', async () => {
    jest.spyOn(outbox, 'retry').mockResolvedValue(undefined as never);
    const server = jest.spyOn(healthApi, 'server');
    __setAdapterForTests(replies({ '/health': [ok], '/health/db': [dbOk] }));
    await Promise.all([checkConnectionNow(), checkConnectionNow()]);
    expect(server).toHaveBeenCalledTimes(1);
  });

  it('the phone going offline while open is remembered from then', () => {
    noteOffline(at(17, 0));
    expect(useConnectionCheck.getState()).toMatchObject({ server: 'unreachable', serverDownSince: at(17, 0) });
    noteOffline(at(17, 5));
    expect(useConnectionCheck.getState().serverDownSince).toBe(at(17, 0));
  });
});
