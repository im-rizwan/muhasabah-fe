import { QueryClient, QueryObserver } from '@tanstack/react-query';
import { ApiError } from '@/api/errors';
import { memoryStorage, type KeyValueStorage } from '@/services/kv-storage';
import { ASKED_WAIT_MAX_MS, backoffDelay, BACKOFF_MAX_MS, classifyFailure, holdsWholeQueue, PARK_AFTER_ATTEMPTS, PARKED_RETRY_MS } from '../classify';
import { Outbox, type OutboxDeps } from '../outbox';
import { __clearDefinitionsForTests, defineOfflineMutation } from '../registry';
import type { OutboxEvent, OutboxRequest } from '../types';

type Sent = OutboxRequest & { idempotencyKey: string; signal?: AbortSignal };
type Reply = unknown | ApiError | ((req: Sent) => unknown);

interface Log {
  id: string;
  prayerName: string;
  status: string;
}

const LOGS = ['prayers', 'list'] as const;

/** A queue wired to a fake server and a hand-cranked clock. */
function setup(
  options: {
    storage?: KeyValueStorage;
    queryClient?: QueryClient;
    currentOwner?: OutboxDeps['currentOwner'];
    canSend?: OutboxDeps['canSend'];
  } = {}
) {
  const storage = options.storage ?? memoryStorage();
  const queryClient = options.queryClient ?? new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  const sent: Sent[] = [];
  const replies: Reply[] = [];
  const pending: { resolve: (v: unknown) => void; reject: (e: unknown) => void }[] = [];
  let manual = false;
  let now = 1_000;
  const timers: { fn: () => void; at: number }[] = [];
  const events: OutboxEvent[] = [];

  const outbox = new Outbox({
    storage,
    queryClient,
    currentOwner: options.currentOwner,
    ...(options.canSend ? { canSend: options.canSend } : {}),
    now: () => now,
    random: () => 0.5,
    setTimer: (fn, ms) => {
      const t = { fn, at: now + ms };
      timers.push(t);
      return t;
    },
    clearTimer: (t) => {
      const i = timers.indexOf(t as (typeof timers)[number]);
      if (i >= 0) timers.splice(i, 1);
    },
    send: (req) => {
      sent.push(req);
      if (manual) return new Promise((resolve, reject) => pending.push({ resolve, reject }));
      const reply = replies.length ? replies.shift() : { ok: true };
      const value = typeof reply === 'function' ? (reply as (r: Sent) => unknown)(req) : reply;
      return value instanceof ApiError ? Promise.reject(value) : Promise.resolve(value);
    },
  });
  outbox.subscribe((e) => events.push(e));

  return {
    outbox,
    storage,
    queryClient,
    sent,
    events,
    timers,
    /** Queue answers for the next sends, in order. */
    reply: (...r: Reply[]) => replies.push(...r),
    /** Hold every send until answered by hand. */
    holdSends: () => {
      manual = true;
    },
    pending,
    /** Move the clock and run due timers. */
    advance: async (ms: number) => {
      now += ms;
      for (const t of [...timers].filter((x) => x.at <= now)) {
        timers.splice(timers.indexOf(t), 1);
        t.fn();
      }
      await flushPromises();
    },
    /** Let `ms` pass as it would: each timer runs at its own time, timers set meanwhile included. */
    runFor: async (ms: number) => {
      const end = now + ms;
      for (;;) {
        const due = timers.filter((x) => x.at <= end).sort((a, b) => a.at - b.at)[0];
        if (!due) break;
        now = due.at;
        timers.splice(timers.indexOf(due), 1);
        due.fn();
        await flushPromises();
      }
      now = end;
      await flushPromises();
    },
    now: () => now,
  };
}

async function flushPromises(): Promise<void> {
  for (let i = 0; i < 10; i++) await Promise.resolve();
}

const net = () => new ApiError(0, 'NETWORK_ERROR', 'Network Error');

const logPrayer = defineOfflineMutation<{ prayerName: string; status: string }, Log>({
  key: 'test.prayers.log',
  request: (vars, ctx) => ({ method: 'POST', path: '/tracking/prayers/daily', body: vars, clientId: ctx.clientId }),
  optimistic: [
    {
      queryKey: () => LOGS,
      update: (old, vars, ctx) => [...((old as Log[] | undefined) ?? []), { id: ctx.clientId, ...vars }],
    },
  ],
  invalidate: () => [LOGS],
  onConflict: (error, { vars }) =>
    error.code === 'PRAYER_ALREADY_LOGGED' ? { method: 'PUT', path: `/tracking/prayers/daily/existing-${vars.prayerName}`, body: vars } : null,
});

const updatePrayer = defineOfflineMutation<{ id: string; status: string }>({
  key: 'test.prayers.update',
  request: ({ id, status }) => ({ method: 'PUT', path: `/tracking/prayers/daily/${id}`, body: { status } }),
  optimistic: [
    {
      queryKey: () => LOGS,
      update: (old, vars) => ((old as Log[] | undefined) ?? []).map((l) => (l.id === vars.id ? { ...l, status: vars.status } : l)),
    },
  ],
  invalidate: () => [LOGS],
});

const deletePrayer = defineOfflineMutation<{ id: string }>({
  key: 'test.prayers.delete',
  request: ({ id }) => ({ method: 'DELETE', path: `/tracking/prayers/daily/${id}` }),
  optimistic: [{ queryKey: () => LOGS, update: (old, vars) => ((old as Log[] | undefined) ?? []).filter((l) => l.id !== vars.id) }],
  invalidate: () => [LOGS],
});

beforeAll(() => jest.spyOn(console, 'warn').mockImplementation(() => undefined));
afterAll(() => __clearDefinitionsForTests());

describe('classifyFailure', () => {
  it.each([
    [0, 'NETWORK_ERROR', 'offline'],
    [0, 'TIMEOUT', 'offline'],
    [0, 'CANCELED', 'later'],
    [500, 'INTERNAL_SERVER_ERROR', 'later'],
    [503, 'OPERATIONAL_ERROR', 'later'],
    [408, 'OPERATIONAL_ERROR', 'later'],
    [429, 'RATE_LIMITED', 'later'],
    [401, 'SESSION_EXPIRED', 'later'],
    [409, 'IDEMPOTENCY_REQUEST_IN_PROGRESS', 'later'],
    [409, 'PRAYER_ALREADY_LOGGED', 'rejected'],
    [400, 'VALIDATION_ERROR', 'rejected'],
    [404, 'NOT_FOUND', 'rejected'],
    [422, 'IDEMPOTENCY_KEY_REUSED', 'rejected'],
  ])('%i %s → %s', (status, code, expected) => {
    expect(classifyFailure(new ApiError(status, code, ''))).toBe(expected);
  });

  it('counts a DELETE answered 404 or 410 as done, and only a DELETE', () => {
    expect(classifyFailure(new ApiError(404, 'NOT_FOUND', ''), 'DELETE')).toBe('done');
    expect(classifyFailure(new ApiError(410, 'GONE', ''), 'DELETE')).toBe('done');
    expect(classifyFailure(new ApiError(404, 'NOT_FOUND', ''), 'PUT')).toBe('rejected');
    expect(classifyFailure(new ApiError(403, 'FORBIDDEN', ''), 'DELETE')).toBe('rejected');
  });

  it('backs off exponentially, capped, and waits at least as long as a 429 asks', () => {
    const mid = () => 0.5; // no jitter
    expect(backoffDelay(1, undefined, mid)).toBe(2_000);
    expect(backoffDelay(2, undefined, mid)).toBe(4_000);
    expect(backoffDelay(3, undefined, mid)).toBe(8_000);
    expect(backoffDelay(30, undefined, mid)).toBe(BACKOFF_MAX_MS);
    expect(backoffDelay(1, new ApiError(429, 'RATE_LIMITED', '', 120), mid)).toBe(120_000);
  });

  it('never waits longer than the longest wait a server may ask for', () => {
    const mid = () => 0.5;
    // An epoch sent as seconds by mistake would otherwise mean 20,000 days.
    expect(backoffDelay(1, new ApiError(429, 'RATE_LIMITED', '', 1_766_000_000), mid)).toBe(ASKED_WAIT_MAX_MS);
    expect(backoffDelay(1, new ApiError(503, 'UNAVAILABLE', '', -5), mid)).toBe(2_000);
  });

  it('treats a 502 or 504 from a proxy like a 503: the server is down', () => {
    expect(holdsWholeQueue(new ApiError(502, 'BAD_GATEWAY', ''))).toBe('outage');
    expect(holdsWholeQueue(new ApiError(504, 'GATEWAY_TIMEOUT', ''))).toBe('outage');
    expect(holdsWholeQueue(new ApiError(500, 'INTERNAL', ''))).toBeNull();
  });
});

describe('Outbox', () => {
  it('sends writes one at a time, in the order they were made', async () => {
    const t = setup();
    t.holdSends();
    t.outbox.attach('user-1');
    t.outbox.enqueue(updatePrayer, { id: 'a', status: 'PRAYED_ON_TIME' });
    t.outbox.enqueue(updatePrayer, { id: 'b', status: 'PRAYED_LATE' });
    t.outbox.enqueue(deletePrayer, { id: 'c' });
    await flushPromises();

    expect(t.sent.map((s) => s.path)).toEqual(['/tracking/prayers/daily/a']);
    t.pending.shift()?.resolve({});
    await flushPromises();
    expect(t.sent.map((s) => s.path)).toEqual(['/tracking/prayers/daily/a', '/tracking/prayers/daily/b']);
    t.pending.shift()?.resolve({});
    await flushPromises();
    t.pending.shift()?.resolve({});
    await flushPromises();

    expect(t.sent.map((s) => `${s.method} ${s.path}`)).toEqual([
      'PUT /tracking/prayers/daily/a',
      'PUT /tracking/prayers/daily/b',
      'DELETE /tracking/prayers/daily/c',
    ]);
    expect(t.outbox.pendingCount).toBe(0);
    expect(t.events.at(-1)).toEqual({ type: 'drained' });
  });

  it('gives each write its own Idempotency-Key and reuses it on every retry', async () => {
    const t = setup();
    t.reply(net());
    t.outbox.attach('user-1');
    t.outbox.enqueue(logPrayer, { prayerName: 'ASR', status: 'PRAYED_ON_TIME' });
    t.outbox.enqueue(logPrayer, { prayerName: 'MAGHRIB', status: 'PRAYED_ON_TIME' });
    await flushPromises();
    expect(t.events.some((e) => e.type === 'offline')).toBe(true);

    // Back online: a 503, then success after the backoff
    t.reply(new ApiError(503, 'OPERATIONAL_ERROR', 'down'), { id: 'srv-asr' }, { id: 'srv-maghrib' });
    await t.outbox.retry();
    expect(t.outbox.entries[0]?.attempts).toBe(1);
    expect(t.events.some((e) => e.type === 'failed')).toBe(true);
    await t.advance(10_000);

    const asr = t.sent.filter((s) => (s.body as { prayerName: string }).prayerName === 'ASR');
    expect(asr).toHaveLength(3);
    expect(new Set(asr.map((s) => s.idempotencyKey)).size).toBe(1);
    const maghrib = t.sent.find((s) => (s.body as { prayerName: string }).prayerName === 'MAGHRIB');
    expect(maghrib?.idempotencyKey).not.toBe(asr[0]?.idempotencyKey);
    expect(asr[0]?.idempotencyKey).toMatch(/^[0-9a-f-]{36}$/);
    expect(t.outbox.pendingCount).toBe(0);
  });

  it('waits for the backoff before retrying a 5xx, and Retry skips the wait', async () => {
    const t = setup();
    t.reply(new ApiError(500, 'INTERNAL_SERVER_ERROR', ''), new ApiError(500, 'INTERNAL_SERVER_ERROR', ''));
    t.outbox.attach('user-1');
    t.outbox.enqueue(deletePrayer, { id: 'x' });
    await flushPromises();
    expect(t.sent).toHaveLength(1);

    await t.advance(1_000); // backoff is 2 s
    expect(t.sent).toHaveLength(1);
    await t.advance(1_500);
    expect(t.sent).toHaveLength(2);

    // Second failure: 4 s backoff; a manual Retry goes now
    await t.outbox.retry();
    expect(t.sent).toHaveLength(3);
    expect(t.outbox.pendingCount).toBe(0);
  });

  it('applies the change to the cache at once and keeps it over a refetch until sent', async () => {
    const t = setup();
    t.queryClient.setQueryData(LOGS, [{ id: 'srv-fajr', prayerName: 'FAJR', status: 'PRAYED_ON_TIME' }]);
    t.reply(net());
    t.outbox.attach('user-1');
    const { clientId } = t.outbox.enqueue(logPrayer, { prayerName: 'DHUHR', status: 'PRAYED_ON_TIME' });
    expect(t.queryClient.getQueryData<Log[]>(LOGS)?.map((l) => l.id)).toEqual(['srv-fajr', clientId]);
    await flushPromises();

    // The server (which hasn't got the write yet) refreshes the list
    await t.queryClient.fetchQuery({
      queryKey: LOGS,
      queryFn: async () => [{ id: 'srv-fajr', prayerName: 'FAJR', status: 'PRAYED_ON_TIME' }],
    });
    expect(t.queryClient.getQueryData<Log[]>(LOGS)?.map((l) => l.prayerName)).toEqual(['FAJR', 'DHUHR']);
  });

  it('survives a restart and sends what was saved, with the same key', async () => {
    const storage = memoryStorage();
    const first = setup({ storage });
    first.reply(net());
    first.outbox.attach('user-1');
    first.outbox.enqueue(logPrayer, { prayerName: 'ISHA', status: 'PRAYED_LATE' });
    await flushPromises();
    const key = first.sent[0]?.idempotencyKey;
    first.outbox.dispose();

    const second = setup({ storage });
    expect(second.outbox.pendingCount).toBe(1);
    expect(second.outbox.entries[0]).toMatchObject({ method: 'POST', path: '/tracking/prayers/daily', idempotencyKey: key });
    second.outbox.attach('user-1');
    await flushPromises();
    expect(second.sent[0]?.idempotencyKey).toBe(key);
    expect(second.outbox.pendingCount).toBe(0);
  });

  it('never sends one account’s writes under another', async () => {
    const storage = memoryStorage();
    const first = setup({ storage });
    first.reply(net());
    first.outbox.attach('user-1');
    first.outbox.enqueue(deletePrayer, { id: 'mine' });
    await flushPromises();
    first.outbox.dispose();

    const second = setup({ storage });
    second.outbox.attach('user-2');
    await flushPromises();
    expect(second.sent).toHaveLength(0);
    expect(second.outbox.pendingCount).toBe(0);
  });

  it('lets the conflict handler turn a 409 into a PUT, with a fresh key', async () => {
    const t = setup();
    t.reply(new ApiError(409, 'PRAYER_ALREADY_LOGGED', 'already'), { id: 'existing-ASR' });
    t.outbox.attach('user-1');
    t.outbox.enqueue(logPrayer, { prayerName: 'ASR', status: 'PRAYED_LATE' });
    await flushPromises();

    expect(t.sent.map((s) => `${s.method} ${s.path}`)).toEqual([
      'POST /tracking/prayers/daily',
      'PUT /tracking/prayers/daily/existing-ASR',
    ]);
    expect(t.sent[1]?.idempotencyKey).not.toBe(t.sent[0]?.idempotencyKey);
    expect(t.outbox.pendingCount).toBe(0);
    expect(t.events.some((e) => e.type === 'rejected')).toBe(false);
  });

  it('drops a refused write, rolls back by refreshing its queries, and reports it', async () => {
    const t = setup();
    const invalidate = jest.spyOn(t.queryClient, 'invalidateQueries');
    t.reply(new ApiError(422, 'OPERATIONAL_ERROR', 'bad'), {});
    t.outbox.attach('user-1');
    const waiting = t.outbox.waitFor(t.outbox.enqueue(updatePrayer, { id: 'gone', status: 'MISSED' }).entryId as string);
    t.outbox.enqueue(deletePrayer, { id: 'other' });
    await expect(waiting).rejects.toMatchObject({ status: 422 });
    await flushPromises();

    expect(t.events.find((e) => e.type === 'rejected')).toMatchObject({ error: { status: 422 } });
    // The next write still went, and the cache was refreshed once the queue drained
    expect(t.sent.map((s) => s.method)).toEqual(['PUT', 'DELETE']);
    expect(invalidate).toHaveBeenCalledWith({ queryKey: LOGS });
    expect(t.outbox.pendingCount).toBe(0);
  });

  it('rolls the cache back to the server’s data, keeping writes still queued', async () => {
    const t = setup();
    const server: Log[] = [{ id: 'srv-fajr', prayerName: 'FAJR', status: 'PRAYED_ON_TIME' }];
    const observer = new QueryObserver(t.queryClient, { queryKey: LOGS, queryFn: async () => server.map((l) => ({ ...l })) });
    const unsubscribe = observer.subscribe(() => undefined);
    await flushPromises();

    t.holdSends();
    t.outbox.attach('user-1');
    t.outbox.enqueue(updatePrayer, { id: 'srv-fajr', status: 'MISSED' }); // will be refused
    t.outbox.enqueue(deletePrayer, { id: 'srv-other' }); // in flight during the refetch
    const { clientId } = t.outbox.enqueue(logPrayer, { prayerName: 'ASR', status: 'PRAYED_ON_TIME' }); // still queued
    expect(t.queryClient.getQueryData<Log[]>(LOGS)).toEqual([
      { id: 'srv-fajr', prayerName: 'FAJR', status: 'MISSED' },
      { id: clientId, prayerName: 'ASR', status: 'PRAYED_ON_TIME' },
    ]);

    await flushPromises();
    t.pending.shift()?.reject(new ApiError(422, 'OPERATIONAL_ERROR', 'refused'));
    await flushPromises();
    await flushPromises();

    expect(t.queryClient.getQueryData<Log[]>(LOGS)).toEqual([
      { id: 'srv-fajr', prayerName: 'FAJR', status: 'PRAYED_ON_TIME' },
      { id: clientId, prayerName: 'ASR', status: 'PRAYED_ON_TIME' },
    ]);
    unsubscribe();
  });

  it('drops writes that depend on a refused create', async () => {
    const t = setup();
    t.reply(new ApiError(400, 'VALIDATION_ERROR', 'bad'));
    t.holdSends();
    t.outbox.attach('user-1');
    const { clientId } = t.outbox.enqueue(logPrayer, { prayerName: 'FAJR', status: 'PRAYED_ON_TIME' });
    t.outbox.enqueue(updatePrayer, { id: clientId, status: 'PRAYED_LATE' });
    await flushPromises();
    t.pending.shift()?.reject(new ApiError(400, 'VALIDATION_ERROR', 'bad'));
    await flushPromises();
    expect(t.sent).toHaveLength(1);
    expect(t.outbox.pendingCount).toBe(0);
  });

  it('swaps a local id for the server’s once the create is sent', async () => {
    const t = setup();
    t.holdSends();
    t.outbox.attach('user-1');
    const { clientId } = t.outbox.enqueue(logPrayer, { prayerName: 'FAJR', status: 'PRAYED_ON_TIME' });
    t.outbox.enqueue(updatePrayer, { id: clientId, status: 'PRAYED_LATE' });
    await flushPromises();
    t.pending.shift()?.resolve({ id: 'srv-42' });
    await flushPromises();
    expect(t.sent[1]?.path).toBe('/tracking/prayers/daily/srv-42');

    // A later Undo that still holds the local id goes to the real one
    t.pending.shift()?.resolve({});
    await flushPromises();
    t.outbox.enqueue(deletePrayer, { id: clientId });
    await flushPromises();
    expect(t.sent[2]).toMatchObject({ method: 'DELETE', path: '/tracking/prayers/daily/srv-42' });
  });

  it('tells a screen the server’s id for a local id once the create is sent', async () => {
    const t = setup();
    t.holdSends();
    t.outbox.attach('user-1');
    const { clientId } = t.outbox.enqueue(logPrayer, { prayerName: 'FAJR', status: 'PRAYED_ON_TIME' });
    expect(t.outbox.serverIdOf(clientId)).toBe(clientId);
    await flushPromises();
    t.pending.shift()?.resolve({ id: 'srv-7' });
    await flushPromises();
    expect(t.outbox.serverIdOf(clientId)).toBe('srv-7');
    expect(t.outbox.serverIdOf('srv-3')).toBe('srv-3');
  });

  it('turns an Undo of an unsent create into nothing at all', async () => {
    const t = setup();
    t.queryClient.setQueryData(LOGS, []);
    t.outbox.attach('user-1');
    t.outbox.detach(); // nothing goes out
    const { clientId } = t.outbox.enqueue(logPrayer, { prayerName: 'ASR', status: 'PRAYED_ON_TIME' });
    t.outbox.enqueue(updatePrayer, { id: clientId, status: 'PRAYED_LATE' });
    const undo = t.outbox.enqueue(deletePrayer, { id: clientId });

    expect(undo.entryId).toBeNull();
    expect(t.outbox.pendingCount).toBe(0);
    expect(t.queryClient.getQueryData(LOGS)).toEqual([]);
    t.outbox.attach('user-1');
    await flushPromises();
    expect(t.sent).toHaveLength(0);
  });

  it('on sign-out sends what it can, then clears what is left', async () => {
    const t = setup();
    t.reply(new ApiError(500, 'INTERNAL_SERVER_ERROR', ''));
    t.outbox.attach('user-1');
    t.outbox.enqueue(deletePrayer, { id: 'a' });
    t.outbox.enqueue(deletePrayer, { id: 'b' });
    await flushPromises();

    // The independent write went on while the first one backs off
    expect(t.sent.map((s) => s.path)).toEqual(['/tracking/prayers/daily/a', '/tracking/prayers/daily/b']);
    expect(t.outbox.pendingCount).toBe(1);
    t.reply({});
    await t.outbox.retry();
    expect(t.outbox.pendingCount).toBe(0);

    // Still unreachable at sign-out: the last try fails, so one write is discarded
    t.reply(new ApiError(503, 'OPERATIONAL_ERROR', ''), new ApiError(503, 'OPERATIONAL_ERROR', ''));
    t.outbox.enqueue(deletePrayer, { id: 'c' });
    await flushPromises();
    const sentBefore = t.sent.length;
    const left = await t.outbox.drainForSignOut(1_000);
    expect(t.sent.length).toBe(sentBefore + 1);
    expect(left).toBe(1);
    expect(t.outbox.pendingCount).toBe(0);
    expect(JSON.parse(t.storage.getString('outbox.v1') ?? '{}')).toMatchObject({ ownerId: null, entries: [] });
  });

  it('takes the words of what it sent out of the file: at sign-out, and at a start with nobody and nothing in it', () => {
    const storage = memoryStorage();
    const wiped = jest.spyOn(storage, 'clear');
    const make = () => new Outbox({ storage, queryClient: setup().queryClient, canSend: () => false, send: async () => ({}) });
    const first = make();
    first.attach('user-1');
    first.enqueue(deletePrayer, { id: 'a' });
    first.dispose();
    wiped.mockClear();
    // Something waits: it is all still there
    const second = make();
    expect(wiped).not.toHaveBeenCalled();
    expect(second.pendingCount).toBe(1);
    second.clear();
    expect(wiped).toHaveBeenCalledTimes(1);
    second.dispose();
    make().dispose();
    expect(wiped).toHaveBeenCalledTimes(2);
    // Also when the phone had no room for it that time: the file is empty by now, and may still hold the words
    make().dispose();
    expect(wiped).toHaveBeenCalledTimes(3);
  });

  it('holds new writes while the connection is known to be down', async () => {
    let online = false;
    const t = setup();
    const outbox = new Outbox({
      storage: memoryStorage(),
      queryClient: t.queryClient,
      canSend: () => online,
      send: async () => ({}),
    });
    const sends = jest.fn();
    outbox.subscribe((e) => e.type === 'sent' && sends());
    outbox.attach('user-1'); // attach flushes an empty queue
    outbox.enqueue(deletePrayer, { id: 'a' });
    await flushPromises();
    expect(sends).not.toHaveBeenCalled();
    online = true;
    await outbox.retry();
    expect(sends).toHaveBeenCalledTimes(1);
    outbox.dispose();
  });
});

describe('Outbox fixes', () => {
  /** Like logPrayer, but replaces by prayerName (one log per prayer), as docs/ARCHITECTURE.md recommends. */
  const logOnce = defineOfflineMutation<{ prayerName: string; status: string }, Log>({
    key: 'test.prayers.logOnce',
    request: (vars, ctx) => ({ method: 'POST', path: '/tracking/prayers/daily', body: vars, clientId: ctx.clientId }),
    optimistic: [
      {
        queryKey: () => LOGS,
        update: (old, vars, ctx) => [
          ...((old as Log[] | undefined) ?? []).filter((l) => l.prayerName !== vars.prayerName),
          { id: ctx.clientId, ...vars },
        ],
      },
    ],
    invalidate: () => [LOGS],
  });

  const ids = (t: ReturnType<typeof setup>) => t.queryClient.getQueryData<Log[]>(LOGS)?.map((l) => l.id);

  const deleteReading = defineOfflineMutation<{ id: string }>({
    key: 'test.quran.delete',
    request: ({ id }) => ({ method: 'DELETE', path: `/tracking/quran/${id}` }),
  });

  // B1
  it('sends the Undo of a create that may already be on the server, with the server’s id', async () => {
    const t = setup();
    t.queryClient.setQueryData(LOGS, []);
    t.reply(new ApiError(0, 'TIMEOUT', 'timeout')); // the POST may have landed; the answer was lost
    t.outbox.attach('user-1');
    const { clientId } = t.outbox.enqueue(logPrayer, { prayerName: 'ASR', status: 'PRAYED_ON_TIME' });
    await flushPromises();

    t.holdSends();
    const undo = t.outbox.enqueue(deletePrayer, { id: clientId });
    expect(undo.entryId).not.toBeNull();
    expect(t.outbox.pendingCount).toBe(2);
    expect(t.queryClient.getQueryData(LOGS)).toEqual([]);

    await flushPromises();
    t.pending.shift()?.resolve({ id: 'srv-asr' }); // the replayed POST: the server had it
    await flushPromises();
    t.pending.shift()?.resolve({});
    await flushPromises();
    expect(t.sent.map((s) => `${s.method} ${s.path}`)).toEqual([
      'POST /tracking/prayers/daily',
      'POST /tracking/prayers/daily',
      'DELETE /tracking/prayers/daily/srv-asr',
    ]);
    expect(t.sent[0]?.idempotencyKey).toBe(t.sent[1]?.idempotencyKey);
    expect(t.outbox.pendingCount).toBe(0);
  });

  it('does not cancel a create that is waiting on a 5xx backoff', async () => {
    const t = setup();
    t.reply(new ApiError(503, 'OPERATIONAL_ERROR', 'waking'));
    t.outbox.attach('user-1');
    const { clientId } = t.outbox.enqueue(logPrayer, { prayerName: 'ASR', status: 'PRAYED_ON_TIME' });
    await flushPromises();
    expect(t.outbox.enqueue(deletePrayer, { id: clientId }).entryId).not.toBeNull();
    expect(t.outbox.pendingCount).toBe(2);
  });

  // B2 (queue half)
  it('abandons a pass stuck on a request when cleared, so the next sign-in sends again', async () => {
    const t = setup();
    t.holdSends();
    t.outbox.attach('user-1');
    t.outbox.enqueue(deletePrayer, { id: 'a' });
    await flushPromises();
    expect(t.sent).toHaveLength(1);
    const stuck = t.sent[0];

    t.outbox.clear(); // sign-out while the request waits (e.g. on "sign in again")
    expect(stuck?.signal?.aborted).toBe(true);

    t.outbox.attach('user-1');
    t.outbox.enqueue(deletePrayer, { id: 'b' });
    await flushPromises();
    expect(t.sent.map((s) => s.path)).toEqual(['/tracking/prayers/daily/a', '/tracking/prayers/daily/b']);
    t.pending[1]?.resolve({});
    await flushPromises();
    expect(t.outbox.pendingCount).toBe(0);

    // The abandoned request's late answer changes nothing
    t.pending[0]?.resolve({});
    await flushPromises();
    expect(t.events.filter((e) => e.type === 'sent')).toHaveLength(1);
  });

  // B3
  it('keeps the write when the conflict handler’s own request fails', async () => {
    let handlerOnline = false;
    const logChecked = defineOfflineMutation<{ prayerName: string }>({
      key: 'test.prayers.logChecked',
      request: (vars, ctx) => ({ method: 'POST', path: '/tracking/prayers/daily', body: vars, clientId: ctx.clientId }),
      onConflict: async (error, { vars }) => {
        if (!handlerOnline) throw new ApiError(0, 'NETWORK_ERROR', 'Network Error'); // its GET failed
        return { method: 'PUT', path: `/tracking/prayers/daily/existing-${vars.prayerName}`, body: vars };
      },
    });
    const t = setup();
    t.reply(new ApiError(409, 'PRAYER_ALREADY_LOGGED', 'already'));
    t.outbox.attach('user-1');
    t.outbox.enqueue(logChecked, { prayerName: 'ASR' });
    await flushPromises();

    expect(t.events.some((e) => e.type === 'rejected')).toBe(false);
    expect(t.events.some((e) => e.type === 'offline')).toBe(true);
    expect(t.outbox.pendingCount).toBe(1);
    expect(t.outbox.entries[0]?.replaced).toBeFalsy();

    handlerOnline = true;
    t.reply(new ApiError(409, 'PRAYER_ALREADY_LOGGED', 'already'), {});
    await t.outbox.retry();
    await flushPromises();
    expect(t.sent.map((s) => `${s.method} ${s.path}`).at(-1)).toBe('PUT /tracking/prayers/daily/existing-ASR');
    expect(t.outbox.pendingCount).toBe(0);
  });

  it('retries later, rather than dropping, when a conflict handler throws something else', async () => {
    const broken = defineOfflineMutation<{ id: string }>({
      key: 'test.prayers.brokenHandler',
      request: ({ id }) => ({ method: 'PUT', path: `/tracking/prayers/daily/${id}`, body: {} }),
      onConflict: () => {
        throw new TypeError('bug');
      },
    });
    const t = setup();
    t.reply(new ApiError(409, 'SOMETHING', 'conflict'));
    t.outbox.attach('user-1');
    t.outbox.enqueue(broken, { id: 'a' });
    await flushPromises();
    expect(t.events.some((e) => e.type === 'rejected')).toBe(false);
    expect(t.events.find((e) => e.type === 'failed')).toBeTruthy();
    expect(t.outbox.pendingCount).toBe(1);
  });

  it('still drops the write when the conflict handler’s request is itself refused', async () => {
    const refused = defineOfflineMutation<{ id: string }>({
      key: 'test.prayers.refusedHandler',
      request: ({ id }) => ({ method: 'PUT', path: `/tracking/prayers/daily/${id}`, body: {} }),
      onConflict: () => {
        throw new ApiError(403, 'FORBIDDEN', 'no');
      },
    });
    const t = setup();
    t.reply(new ApiError(409, 'SOMETHING', 'conflict'));
    t.outbox.attach('user-1');
    t.outbox.enqueue(refused, { id: 'a' });
    await flushPromises();
    expect(t.events.some((e) => e.type === 'rejected')).toBe(true);
    expect(t.outbox.pendingCount).toBe(0);
  });

  // B4
  it('holds a restored write until its definition is registered, then uses its conflict handler', async () => {
    const storage = memoryStorage();
    storage.set(
      'outbox.v1',
      JSON.stringify({
        ownerId: 'user-1',
        idMap: {},
        lastSyncedAt: null,
        entries: [
          {
            id: 'e1',
            ownerId: 'user-1',
            kind: 'test.late.log',
            method: 'POST',
            path: '/tracking/prayers/daily',
            body: { prayerName: 'ASR' },
            idempotencyKey: '00000000-0000-4000-8000-000000000001',
            vars: { prayerName: 'ASR' },
            clientId: 'local-1',
            creates: true,
            invalidate: [],
            createdAt: 1,
            attempts: 0,
            nextAttemptAt: 0,
            lastError: null,
          },
        ],
      })
    );
    const t = setup({ storage });
    t.outbox.attach('user-1'); // the area's mutations module hasn't run yet
    t.outbox.enqueue(deleteReading, { id: 'unrelated' }); // another area: doesn't wait for it
    await flushPromises();
    expect(t.sent.map((s) => s.path)).toEqual(['/tracking/quran/unrelated']);
    expect(t.outbox.pendingCount).toBe(1);

    t.reply(new ApiError(409, 'PRAYER_ALREADY_LOGGED', 'already'), { id: 'existing-ASR' });
    defineOfflineMutation<{ prayerName: string }>({
      key: 'test.late.log',
      request: (vars, ctx) => ({ method: 'POST', path: '/tracking/prayers/daily', body: vars, clientId: ctx.clientId }),
      onConflict: (_error, { vars }) => ({ method: 'PUT', path: `/tracking/prayers/daily/existing-${vars.prayerName}`, body: vars }),
    });
    await flushPromises();
    expect(t.sent.slice(1).map((s) => `${s.method} ${s.path}`)).toEqual([
      'POST /tracking/prayers/daily',
      'PUT /tracking/prayers/daily/existing-ASR',
    ]);
    expect(t.events.some((e) => e.type === 'rejected')).toBe(false);
    expect(t.outbox.pendingCount).toBe(0);
  });

  // B5
  it('removes the row at once when a sent create is undone', async () => {
    const t = setup();
    t.queryClient.setQueryData(LOGS, []);
    t.reply({ id: 'srv-1' });
    t.outbox.attach('user-1');
    const { clientId } = t.outbox.enqueue(logPrayer, { prayerName: 'ASR', status: 'PRAYED_ON_TIME' });
    await flushPromises();
    expect(ids(t)).toEqual(['srv-1']);

    t.holdSends();
    t.outbox.enqueue(deletePrayer, { id: clientId }); // the toast's Undo still holds the local id
    expect(t.queryClient.getQueryData(LOGS)).toEqual([]);
    await flushPromises();
    expect(t.sent.at(-1)).toMatchObject({ method: 'DELETE', path: '/tracking/prayers/daily/srv-1' });
  });

  // N1
  it('lets a conflict handler resolve a create with the server’s row, so later writes use its id', async () => {
    const logResolved = defineOfflineMutation<{ prayerName: string }>({
      key: 'test.prayers.logResolved',
      request: (vars, ctx) => ({ method: 'POST', path: '/tracking/prayers/daily', body: vars, clientId: ctx.clientId }),
      onConflict: (_error, { vars }) => ({ resolved: true, data: { id: `existing-${vars.prayerName}` } }),
    });
    const t = setup();
    t.reply(new ApiError(409, 'PRAYER_ALREADY_LOGGED', 'already'), {});
    t.outbox.attach('user-1');
    t.outbox.detach();
    const { clientId } = t.outbox.enqueue(logResolved, { prayerName: 'ASR' });
    t.outbox.enqueue(updatePrayer, { id: clientId, status: 'PRAYED_LATE' });
    t.outbox.attach('user-1');
    await flushPromises();
    expect(t.sent.map((s) => `${s.method} ${s.path}`)).toEqual([
      'POST /tracking/prayers/daily',
      'PUT /tracking/prayers/daily/existing-ASR',
    ]);
    expect(t.events.some((e) => e.type === 'rejected')).toBe(false);
  });

  // B2 (rereview-m12): a create that turned out to be an item already on the server, kept as it is
  describe('a create resolved to an item already there (existing)', () => {
    const logKept = defineOfflineMutation<{ prayerName: string; status: string }>({
      key: 'test.prayers.logKept',
      request: (vars, ctx) => ({ method: 'POST', path: '/tracking/prayers/daily', body: vars, clientId: ctx.clientId }),
      optimistic: [{ queryKey: () => LOGS, update: (old, vars, ctx) => [...((old as Log[] | undefined) ?? []).filter((l) => l.prayerName !== vars.prayerName), { id: ctx.clientId, ...vars }] }],
      invalidate: () => [LOGS],
      onConflict: (_error, { vars }) => ({ resolved: true, data: { id: `existing-${vars.prayerName}`, prayerName: vars.prayerName, status: 'PRAYED_LATE' }, existing: true }),
    });
    const conflict = () => new ApiError(409, 'PRAYER_ALREADY_LOGGED', 'already');

    it('its Undo afterwards (a DELETE of its local id) is never sent; a Clear of the item’s own id is', async () => {
      const t = setup();
      t.reply(conflict());
      t.outbox.attach('user-1');
      const { clientId } = t.outbox.enqueue(logKept, { prayerName: 'ASR', status: 'PRAYED_ON_TIME' });
      await flushPromises();
      expect(t.outbox.pendingCount).toBe(0);
      expect(t.events.some((e) => e.type === 'rejected')).toBe(false);

      const undo = t.outbox.enqueue(deletePrayer, { id: clientId });
      expect(undo.entryId).toBeNull();
      await flushPromises();
      expect(t.sent.map((s) => `${s.method} ${s.path}`)).toEqual(['POST /tracking/prayers/daily']);

      // Seen on screen and cleared by its own id: that is the person's to delete
      t.outbox.enqueue(deletePrayer, { id: 'existing-ASR' });
      await flushPromises();
      expect(t.sent.map((s) => `${s.method} ${s.path}`).at(-1)).toBe('DELETE /tracking/prayers/daily/existing-ASR');
    });

    it('an Undo queued behind it is dropped, not sent to the item; an edit queued behind it goes to the item', async () => {
      const t = setup();
      t.holdSends();
      t.outbox.attach('user-1');
      const { clientId } = t.outbox.enqueue(logKept, { prayerName: 'ASR', status: 'PRAYED_ON_TIME' });
      await flushPromises();
      // In flight, so the Undo can't cancel it: both are queued behind it
      t.outbox.enqueue(updatePrayer, { id: clientId, status: 'QADA' });
      const undo = t.outbox.enqueue(deletePrayer, { id: clientId });
      expect(undo.entryId).not.toBeNull();
      const settled = t.outbox.waitFor(undo.entryId!);
      t.pending.shift()!.reject(conflict());
      await flushPromises();
      await expect(settled).resolves.toBeUndefined();
      t.pending.shift()!.resolve({ id: 'existing-ASR' });
      await flushPromises();
      expect(t.sent.map((s) => `${s.method} ${s.path}`)).toEqual(['POST /tracking/prayers/daily', 'PUT /tracking/prayers/daily/existing-ASR']);
      expect(t.outbox.pendingCount).toBe(0);
    });

    // rereview2-m12 note 1: edits made over a guess of what the item held never overwrite it
    describe('with dropEdits', () => {
      const logKeptAsIs = defineOfflineMutation<{ prayerName: string; status: string }>({
        key: 'test.prayers.logKeptAsIs',
        request: (vars, ctx) => ({ method: 'POST', path: '/tracking/prayers/daily', body: vars, clientId: ctx.clientId }),
        optimistic: [{ queryKey: () => LOGS, update: (old, vars, ctx) => [...((old as Log[] | undefined) ?? []).filter((l) => l.prayerName !== vars.prayerName), { id: ctx.clientId, ...vars }] }],
        invalidate: () => [LOGS],
        onConflict: (_error, { vars }) => ({
          resolved: true,
          data: { id: `existing-${vars.prayerName}`, prayerName: vars.prayerName, status: 'QADA' },
          existing: true,
          dropEdits: true,
        }),
      });
      const tagPrayer = defineOfflineMutation<{ logId: string }>({
        key: 'test.prayers.tag',
        request: (vars) => ({ method: 'POST', path: '/tracking/tags', body: vars }),
      });

      it('every write queued to its local id is dropped, edits included; one that only refers to it still goes to its id', async () => {
        const t = setup();
        t.reply(conflict());
        t.outbox.attach('user-1');
        t.outbox.detach();
        const { clientId } = t.outbox.enqueue(logKeptAsIs, { prayerName: 'FAJR', status: 'PRAYED_ON_TIME' });
        const edit = t.outbox.enqueue(updatePrayer, { id: clientId, status: 'PRAYED_LATE' });
        t.outbox.enqueue(updatePrayer, { id: clientId, status: 'PRAYED_ON_TIME' }); // the edit's Undo
        t.outbox.enqueue(tagPrayer, { logId: clientId });
        const settled = t.outbox.waitFor(edit.entryId!);
        t.outbox.attach('user-1');
        await flushPromises();
        await expect(settled).resolves.toBeUndefined();
        expect(t.sent.map((s) => `${s.method} ${s.path}`)).toEqual(['POST /tracking/prayers/daily', 'POST /tracking/tags']);
        expect(t.sent.at(-1)!.body).toEqual({ logId: 'existing-FAJR' });
        expect(t.outbox.pendingCount).toBe(0);
        expect(t.events.some((e) => e.type === 'rejected')).toBe(false);
        expect(t.events.find((e) => e.type === 'sent')).toMatchObject({ existing: true });
      });

      it('an edit made later by its local id (an Undo of an edit made before it was sent) is never sent, after a restart too', async () => {
        const storage = memoryStorage();
        const first = setup({ storage });
        first.holdSends();
        first.outbox.attach('user-1');
        const { clientId } = first.outbox.enqueue(logKeptAsIs, { prayerName: 'FAJR', status: 'PRAYED_ON_TIME' });
        await flushPromises();
        first.outbox.enqueue(updatePrayer, { id: clientId, status: 'PRAYED_LATE' });
        first.pending.shift()!.reject(conflict());
        await flushPromises();
        expect(first.sent.map((s) => `${s.method} ${s.path}`)).toEqual(['POST /tracking/prayers/daily']);
        expect(first.outbox.enqueue(updatePrayer, { id: clientId, status: 'PRAYED_ON_TIME' }).entryId).toBeNull();
        await flushPromises();
        expect(first.sent).toHaveLength(1);
        first.outbox.dispose();

        const second = setup({ storage });
        second.outbox.attach('user-1');
        expect(second.outbox.enqueue(updatePrayer, { id: clientId, status: 'PRAYED_ON_TIME' }).entryId).toBeNull();
        // Seen on screen and changed by its own id: that goes
        second.outbox.enqueue(updatePrayer, { id: 'existing-FAJR', status: 'PRAYED_LATE' });
        await flushPromises();
        expect(second.sent.map((s) => `${s.method} ${s.path}`)).toEqual(['PUT /tracking/prayers/daily/existing-FAJR']);
      });

      it('is forgotten when another account attaches', async () => {
        const t = setup();
        t.reply(conflict());
        t.outbox.attach('user-1');
        const { clientId } = t.outbox.enqueue(logKeptAsIs, { prayerName: 'FAJR', status: 'PRAYED_ON_TIME' });
        await flushPromises();
        t.outbox.attach('user-2');
        expect(t.outbox.enqueue(updatePrayer, { id: clientId, status: 'PRAYED_LATE' }).entryId).not.toBeNull();
      });
    });

    it('is remembered across a restart', async () => {
      const storage = memoryStorage();
      const first = setup({ storage });
      first.reply(conflict());
      first.outbox.attach('user-1');
      const { clientId } = first.outbox.enqueue(logKept, { prayerName: 'ASR', status: 'PRAYED_ON_TIME' });
      await flushPromises();
      first.outbox.dispose();

      const second = setup({ storage });
      second.outbox.attach('user-1');
      expect(second.outbox.enqueue(deletePrayer, { id: clientId }).entryId).toBeNull();
      await flushPromises();
      expect(second.sent).toEqual([]);
    });

    it('a create the server made is undone as before', async () => {
      const t = setup();
      t.reply({ id: 'srv-1' });
      t.outbox.attach('user-1');
      const { clientId } = t.outbox.enqueue(logKept, { prayerName: 'ASR', status: 'PRAYED_ON_TIME' });
      await flushPromises();
      t.outbox.enqueue(deletePrayer, { id: clientId });
      await flushPromises();
      expect(t.sent.at(-1)).toMatchObject({ method: 'DELETE', path: '/tracking/prayers/daily/srv-1' });
    });
  });

  it('never cancels a query on its first load: its answer comes with the pending write laid over it', async () => {
    const t = setup();
    t.reply(net());
    t.outbox.attach('user-1');
    let release: (rows: Log[]) => void = () => undefined;
    const observer = new QueryObserver(t.queryClient, {
      queryKey: LOGS,
      queryFn: () => new Promise<Log[]>((resolve) => (release = resolve)),
    });
    const unsubscribe = observer.subscribe(() => undefined);
    await flushPromises();
    expect(t.queryClient.getQueryState(LOGS)?.fetchStatus).toBe('fetching');
    t.outbox.enqueue(updatePrayer, { id: 'srv-fajr', status: 'QADA' });
    await flushPromises();
    expect(t.queryClient.getQueryState(LOGS)?.fetchStatus).toBe('fetching');
    release([{ id: 'srv-fajr', prayerName: 'FAJR', status: 'PRAYED_ON_TIME' }]);
    await flushPromises();
    expect(t.queryClient.getQueryData(LOGS)).toEqual([{ id: 'srv-fajr', prayerName: 'FAJR', status: 'QADA' }]);
    unsubscribe();
  });

  it('pendingOver lays the pending writes over a base, for a query with no data', async () => {
    const t = setup();
    t.reply(net());
    t.outbox.attach('user-1');
    const { clientId } = t.outbox.enqueue(logPrayer, { prayerName: 'ASR', status: 'PRAYED_ON_TIME' });
    t.outbox.enqueue(logPrayer, { prayerName: 'ISHA', status: 'PRAYED_ON_TIME' });
    t.outbox.enqueue(updatePrayer, { id: clientId, status: 'QADA' });
    await flushPromises();
    expect(t.outbox.pendingOver<Log[]>(LOGS, []).map((l) => [l.prayerName, l.status])).toEqual([
      ['ASR', 'QADA'],
      ['ISHA', 'PRAYED_ON_TIME'],
    ]);
    expect(t.outbox.pendingOver<Log[]>(['other'], [])).toEqual([]);
  });

  // B3 (rereview2-m12): a query that can't load still shows what was sent while it couldn't
  it('pendingOver lays the answers of writes already sent first, under the server’s id, then the pending writes', async () => {
    const logAnswered = defineOfflineMutation<{ prayerName: string; status: string }>({
      key: 'test.prayers.logAnswered',
      request: (vars, ctx) => ({ method: 'POST', path: '/tracking/prayers/daily', body: vars, clientId: ctx.clientId }),
      optimistic: [
        {
          queryKey: () => LOGS,
          update: (old, vars, ctx) => [...((old as Log[] | undefined) ?? []).filter((l) => l.prayerName !== vars.prayerName), { id: ctx.clientId, ...vars }],
          settled: (old, data, vars, ctx) =>
            ctx.existing ? [...((old as Log[] | undefined) ?? []).filter((l) => l.prayerName !== vars.prayerName), data as Log] : [...((old as Log[] | undefined) ?? []), { id: ctx.clientId, ...vars }],
        },
      ],
      onConflict: (_error, { vars }) => ({ resolved: true, data: { id: `existing-${vars.prayerName}`, prayerName: vars.prayerName, status: 'QADA' }, existing: true }),
    });
    const t = setup();
    t.reply({ id: 'srv-1' }, new ApiError(409, 'PRAYER_ALREADY_LOGGED', 'already'), { id: 'srv-1' }, net());
    t.outbox.attach('user-1');
    t.outbox.enqueue(logPrayer, { prayerName: 'ASR', status: 'PRAYED_ON_TIME' }); // no settled: its update, under the server's id
    t.outbox.enqueue(logAnswered, { prayerName: 'FAJR', status: 'PRAYED_ON_TIME' }); // existing: the server's item
    t.outbox.enqueue(updatePrayer, { id: 'srv-1', status: 'PRAYED_LATE' }); // sent: laid in order
    t.outbox.enqueue(updatePrayer, { id: 'srv-1', status: 'MISSED' }); // still pending
    await flushPromises();
    const sent = t.events.flatMap((e) => (e.type === 'sent' ? [{ entry: e.entry, data: e.data, existing: e.existing }] : []));
    expect(sent.map((w) => w.existing)).toEqual([false, true, false]);
    expect(t.outbox.pendingCount).toBe(1);
    expect(t.outbox.pendingOver<Log[]>(LOGS, [], sent)).toEqual([
      { id: 'srv-1', prayerName: 'ASR', status: 'MISSED' },
      { id: 'existing-FAJR', prayerName: 'FAJR', status: 'QADA' },
    ]);
    expect(t.outbox.pendingOver<Log[]>(LOGS, [], sent.slice(0, 1))).toEqual([{ id: 'srv-1', prayerName: 'ASR', status: 'MISSED' }]);
    expect(t.outbox.shows(sent[0]!.entry, LOGS)).toBe(true);
    expect(t.outbox.shows(sent[0]!.entry, ['other'])).toBe(false);
  });

  it('pendingOver shows nothing for an existing answer without settled: the write’s own values aren’t the item’s', async () => {
    const t = setup();
    t.reply(new ApiError(409, 'PRAYER_ALREADY_LOGGED', 'already'));
    const logKeptBare = defineOfflineMutation<{ prayerName: string; status: string }>({
      key: 'test.prayers.logKeptBare',
      request: (vars, ctx) => ({ method: 'POST', path: '/tracking/prayers/daily', body: vars, clientId: ctx.clientId }),
      optimistic: [{ queryKey: () => LOGS, update: (old, vars, ctx) => [...((old as Log[] | undefined) ?? []), { id: ctx.clientId, ...vars }] }],
      onConflict: () => ({ resolved: true, data: { id: 'existing-ASR' }, existing: true }),
    });
    t.outbox.attach('user-1');
    t.outbox.enqueue(logKeptBare, { prayerName: 'ASR', status: 'PRAYED_ON_TIME' });
    await flushPromises();
    const sent = t.events.flatMap((e) => (e.type === 'sent' ? [{ entry: e.entry, data: e.data, existing: e.existing }] : []));
    expect(sent).toHaveLength(1);
    expect(t.outbox.pendingOver<Log[]>(LOGS, [], sent)).toEqual([]);
  });

  it('drops, rather than sends to a local id, what depends on a create resolved without data', async () => {
    const logBare = defineOfflineMutation<{ prayerName: string }>({
      key: 'test.prayers.logBare',
      request: (vars, ctx) => ({ method: 'POST', path: '/tracking/prayers/daily', body: vars, clientId: ctx.clientId }),
      onConflict: () => 'resolved',
    });
    const t = setup();
    t.reply(new ApiError(409, 'PRAYER_ALREADY_LOGGED', 'already'));
    t.outbox.attach('user-1');
    t.outbox.detach();
    const { clientId } = t.outbox.enqueue(logBare, { prayerName: 'ASR' });
    t.outbox.enqueue(updatePrayer, { id: clientId, status: 'PRAYED_LATE' });
    t.outbox.attach('user-1');
    await flushPromises();
    expect(t.sent.map((s) => s.path)).toEqual(['/tracking/prayers/daily']);
    expect(t.outbox.pendingCount).toBe(0);
  });

  // N2
  it('counts a DELETE replayed after a lost answer as sent', async () => {
    const t = setup();
    t.reply(new ApiError(0, 'TIMEOUT', 'timeout'));
    t.outbox.attach('user-1');
    t.outbox.enqueue(deletePrayer, { id: 'srv-5' });
    await flushPromises();
    t.reply(new ApiError(404, 'NOT_FOUND', 'gone'));
    await t.outbox.retry();
    await flushPromises();
    expect(t.events.some((e) => e.type === 'rejected')).toBe(false);
    expect(t.events.some((e) => e.type === 'sent')).toBe(true);
    expect(t.outbox.pendingCount).toBe(0);
  });

  // N3
  it('parks a write that keeps failing, sends what doesn’t depend on it, and retries it on request', async () => {
    const t = setup();
    let broken = true;
    // The server fails every PUT to "bad" (a bug triggered by one payload) and accepts the rest
    const fail = (req: Sent) => (broken && req.method === 'PUT' ? new ApiError(500, 'INTERNAL_SERVER_ERROR', 'bug') : {});
    t.reply(...Array.from({ length: 50 }, () => fail));
    t.outbox.attach('user-1');
    t.outbox.enqueue(updatePrayer, { id: 'bad', status: 'MISSED' });
    t.outbox.enqueue(deletePrayer, { id: 'bad' }); // same item: must wait
    t.outbox.enqueue(deletePrayer, { id: 'other' }); // independent: goes
    await flushPromises();
    for (let i = 0; i < PARK_AFTER_ATTEMPTS; i++) await t.advance(BACKOFF_MAX_MS);

    expect(t.sent.filter((s) => s.method === 'PUT')).toHaveLength(PARK_AFTER_ATTEMPTS);
    expect(t.sent.filter((s) => s.method === 'DELETE').map((s) => s.path)).toEqual(['/tracking/prayers/daily/other']);
    expect(t.outbox.pendingCount).toBe(2);
    expect(t.outbox.parkedCount).toBe(1);
    expect(t.events.find((e) => e.type === 'parked')).toMatchObject({ error: { status: 500 } });
    expect(t.events.filter((e) => e.type === 'changed').at(-1)).toEqual({ type: 'changed', pending: 2, parked: 1 });
    expect(t.events.some((e) => e.type === 'rejected')).toBe(false);

    // retry() without `parked` leaves it parked; with it (reconnect, foreground, Retry) it is tried again
    const before = t.sent.length;
    await t.outbox.retry();
    expect(t.sent.length).toBe(before);
    broken = false;
    await t.outbox.retry({ parked: true });
    await flushPromises();
    expect(t.sent.slice(before).map((s) => `${s.method} ${s.path}`)).toEqual([
      'PUT /tracking/prayers/daily/bad',
      'DELETE /tracking/prayers/daily/bad',
    ]);
    expect(t.outbox.pendingCount).toBe(0);
    expect(t.outbox.parkedCount).toBe(0);
  });

  // N4 (with an idempotent updater, as types.ts requires)
  it('shows a create once when a refetch lands while it is in flight', async () => {
    const t = setup();
    t.queryClient.setQueryData(LOGS, []);
    t.holdSends();
    t.outbox.attach('user-1');
    const { clientId } = t.outbox.enqueue(logOnce, { prayerName: 'ASR', status: 'PRAYED_ON_TIME' });
    await flushPromises();

    // The server saved it already; the refetch has its copy
    await t.queryClient.fetchQuery({ queryKey: LOGS, queryFn: async () => [{ id: 'srv-1', prayerName: 'ASR', status: 'PRAYED_ON_TIME' }] });
    expect(ids(t)).toEqual([clientId]);
    t.pending.shift()?.resolve({ id: 'srv-1', prayerName: 'ASR', status: 'PRAYED_ON_TIME' });
    await flushPromises();
    expect(ids(t)).toEqual(['srv-1']);
  });

  it('lays an in-flight write back over a refetch if it then fails', async () => {
    const t = setup();
    t.queryClient.setQueryData(LOGS, []);
    t.holdSends();
    t.outbox.attach('user-1');
    const { clientId } = t.outbox.enqueue(logPrayer, { prayerName: 'ASR', status: 'PRAYED_ON_TIME' });
    await flushPromises();
    await t.queryClient.fetchQuery({ queryKey: LOGS, queryFn: async () => [] });
    t.pending.shift()?.reject(net());
    await flushPromises();
    expect(ids(t)).toEqual([clientId]);
  });

  it('a replace-by-key updater never shows a pending create twice', async () => {
    const t = setup();
    t.reply(net());
    t.outbox.attach('user-1');
    const { clientId } = t.outbox.enqueue(logOnce, { prayerName: 'ASR', status: 'PRAYED_ON_TIME' });
    await flushPromises();
    // The lost POST did land: the refetch holds the server's copy, and the pending write is laid over it
    await t.queryClient.fetchQuery({ queryKey: LOGS, queryFn: async () => [{ id: 'srv-1', prayerName: 'ASR', status: 'PRAYED_ON_TIME' }] });
    expect(ids(t)).toEqual([clientId]);
  });

  // N5
  it('reports a reset when cleared, so status doesn’t carry over to the next account', async () => {
    const t = setup();
    t.outbox.attach('user-1');
    t.outbox.clear();
    expect(t.events.some((e) => e.type === 'reset')).toBe(true);
  });

  // N6
  it('stamps each write with the account that made it', async () => {
    const storage = memoryStorage();
    let who: string | null = 'user-a';
    const first = setup({ storage, currentOwner: () => who });
    first.reply(net());
    first.outbox.attach('user-a');
    first.outbox.enqueue(deletePrayer, { id: 'a-1' });
    await flushPromises();
    first.outbox.dispose();

    // Next launch: A's session ended; B signs in and saves something before the queue attaches
    who = 'user-b';
    const second = setup({ storage, currentOwner: () => who });
    second.outbox.enqueue(deletePrayer, { id: 'b-1' });
    expect(second.outbox.entries.map((e) => e.ownerId)).toEqual(['user-a', 'user-b']);
    second.outbox.attach('user-b');
    await flushPromises();
    expect(second.sent.map((s) => s.path)).toEqual(['/tracking/prayers/daily/b-1']);
    expect(second.outbox.pendingCount).toBe(0);
  });

  // N9
  it('does not report a cancelled request as offline', async () => {
    const t = setup();
    t.reply(new ApiError(0, 'CANCELED', 'Request cancelled'));
    t.outbox.attach('user-1');
    t.outbox.enqueue(deletePrayer, { id: 'a' });
    await flushPromises();
    expect(t.events.some((e) => e.type === 'offline')).toBe(false);
    expect(t.events.some((e) => e.type === 'failed')).toBe(true);
    expect(t.outbox.pendingCount).toBe(1);
  });
});

describe('Re-review fixes', () => {
  const s500 = () => new ApiError(500, 'INTERNAL_SERVER_ERROR', 'down');
  const failures = (n: number) => Array.from({ length: n }, s500);

  /** Replace-by-prayer, as docs/ARCHITECTURE.md requires. */
  const logOnce = defineOfflineMutation<{ prayerName: string; status: string }, Log>({
    key: 'test.rr.logOnce',
    request: (vars, ctx) => ({ method: 'POST', path: '/tracking/prayers/daily', body: vars, clientId: ctx.clientId }),
    optimistic: [
      {
        queryKey: () => LOGS,
        update: (old, vars, ctx) => [
          ...((old as Log[] | undefined) ?? []).filter((l) => l.prayerName !== vars.prayerName),
          { id: ctx.clientId, ...vars },
        ],
      },
    ],
    invalidate: () => [LOGS],
  });

  /** A create with no natural key: replaced by id. */
  const addNote = defineOfflineMutation<{ text: string }, { id: string; text: string }>({
    key: 'test.rr.addNote',
    request: (vars, ctx) => ({ method: 'POST', path: '/notes', body: vars, clientId: ctx.clientId }),
    optimistic: [
      {
        queryKey: () => ['notes'],
        update: (old, vars, ctx) => [
          ...((old as { id: string }[] | undefined) ?? []).filter((n) => n.id !== ctx.clientId),
          { id: ctx.clientId, ...vars },
        ],
      },
    ],
    invalidate: () => [['notes']],
  });

  const rows = (t: ReturnType<typeof setup>) => t.queryClient.getQueryData<Log[]>(LOGS);

  /** Fails with 500 until it parks. */
  async function parkHead(t: ReturnType<typeof setup>): Promise<void> {
    for (let i = 0; i < PARK_AFTER_ATTEMPTS && !t.outbox.parkedCount; i++) await t.advance(BACKOFF_MAX_MS);
    expect(t.outbox.parkedCount).toBe(1);
  }

  // R1
  describe('parked writes are never stranded', () => {
    it('server 500s until the write parks, then recovers: the write is sent without the person doing anything', async () => {
      const t = setup();
      t.reply(...failures(PARK_AFTER_ATTEMPTS));
      t.outbox.attach('user-1');
      t.outbox.enqueue(updatePrayer, { id: 'a', status: 'MISSED' });
      await flushPromises();
      await parkHead(t);
      expect(t.sent).toHaveLength(PARK_AFTER_ATTEMPTS);

      // The server is back; nobody presses anything
      await t.advance(PARKED_RETRY_MS);
      expect(t.sent).toHaveLength(PARK_AFTER_ATTEMPTS + 1);
      expect(t.outbox.pendingCount).toBe(0);
      expect(t.outbox.parkedCount).toBe(0);
    });

    it('keeps retrying a long outage slowly, parking again in between, and never deletes the write', async () => {
      const t = setup();
      t.reply(...failures(PARK_AFTER_ATTEMPTS * 3));
      t.outbox.attach('user-1');
      t.outbox.enqueue(updatePrayer, { id: 'a', status: 'MISSED' });
      await flushPromises();
      await parkHead(t);
      for (let round = 0; round < 2; round++) {
        await t.advance(PARKED_RETRY_MS); // unparked with fresh attempts
        expect(t.outbox.parkedCount).toBe(0);
        await parkHead(t);
      }
      expect(t.sent).toHaveLength(PARK_AFTER_ATTEMPTS * 3);
      expect(t.outbox.pendingCount).toBe(1);
      expect(t.events.some((e) => e.type === 'rejected')).toBe(false);

      await t.advance(PARKED_RETRY_MS);
      expect(t.outbox.pendingCount).toBe(0);
    });

    it('gives parked writes fresh attempts when the queue attaches (app start, sign-in)', async () => {
      const storage = memoryStorage();
      const first = setup({ storage });
      first.reply(...failures(PARK_AFTER_ATTEMPTS));
      first.outbox.attach('user-1');
      first.outbox.enqueue(updatePrayer, { id: 'a', status: 'MISSED' });
      await flushPromises();
      await parkHead(first);
      first.outbox.dispose();

      // Next launch: the parked write was saved on the device
      const second = setup({ storage });
      expect(second.outbox.parkedCount).toBe(1);
      second.outbox.attach('user-1');
      await flushPromises();
      expect(second.sent.map((s) => `${s.method} ${s.path}`)).toEqual(['PUT /tracking/prayers/daily/a']);
      expect(second.outbox.pendingCount).toBe(0);
    });

    it('gives parked writes fresh attempts on retry({ parked: true }) (reconnect, foreground)', async () => {
      const t = setup();
      t.reply(...failures(PARK_AFTER_ATTEMPTS));
      t.outbox.attach('user-1');
      t.outbox.enqueue(updatePrayer, { id: 'a', status: 'MISSED' });
      await flushPromises();
      await parkHead(t);
      await t.outbox.retry({ parked: true });
      await flushPromises();
      expect(t.outbox.pendingCount).toBe(0);
      // The slow retry has nothing left to do
      expect(t.timers).toHaveLength(0);
    });

    it('while offline, the slow retry leaves the write to the reconnect', async () => {
      let online = true;
      const t = setup({ canSend: () => online });
      t.reply(...failures(PARK_AFTER_ATTEMPTS));
      t.outbox.attach('user-1');
      t.outbox.enqueue(updatePrayer, { id: 'a', status: 'MISSED' });
      await flushPromises();
      await parkHead(t);
      online = false;
      await t.advance(PARKED_RETRY_MS);
      expect(t.sent).toHaveLength(PARK_AFTER_ATTEMPTS);
      expect(t.outbox.parkedCount).toBe(1);
      online = true;
      await t.advance(PARKED_RETRY_MS);
      expect(t.outbox.pendingCount).toBe(0);
    });

    it('stops the slow retry when the queue is detached or cleared', async () => {
      const t = setup();
      t.reply(...failures(PARK_AFTER_ATTEMPTS));
      t.outbox.attach('user-1');
      t.outbox.enqueue(updatePrayer, { id: 'a', status: 'MISSED' });
      await flushPromises();
      await parkHead(t);
      expect(t.timers).toHaveLength(1);
      t.outbox.detach();
      expect(t.timers).toHaveLength(0);
      await t.advance(PARKED_RETRY_MS);
      expect(t.sent).toHaveLength(PARK_AFTER_ATTEMPTS);
    });

    it('gives parked writes one last try at sign-out', async () => {
      const t = setup();
      t.reply(...failures(PARK_AFTER_ATTEMPTS));
      t.outbox.attach('user-1');
      t.outbox.enqueue(updatePrayer, { id: 'a', status: 'MISSED' });
      await flushPromises();
      await parkHead(t);
      await expect(t.outbox.drainForSignOut(4_000)).resolves.toBe(0);
      expect(t.sent).toHaveLength(PARK_AFTER_ATTEMPTS + 1);
    });
  });

  // R2
  describe('a held write holds every later write to its path or under it', () => {
    /** The backend's one-log-per-prayer-per-day rule, as a tiny stateful server. */
    function prayerServer() {
      const logs = new Map<string, Log>();
      let next = 1;
      return {
        logs,
        handle(req: Sent): unknown {
          const id = req.path.split('/')[4];
          if (req.method === 'POST') {
            const body = req.body as { prayerName: string; status: string };
            if ([...logs.values()].some((l) => l.prayerName === body.prayerName)) {
              return new ApiError(409, 'PRAYER_ALREADY_LOGGED', 'already');
            }
            const log = { id: `srv-${next++}`, ...body };
            logs.set(log.id, log);
            return log;
          }
          const log = id ? logs.get(id) : undefined;
          if (!log || !id) return new ApiError(404, 'NOT_FOUND', 'gone');
          if (req.method === 'DELETE') {
            logs.delete(id);
            return {};
          }
          Object.assign(log, req.body);
          return log;
        },
      };
    }

    const logChecked = defineOfflineMutation<{ prayerName: string; status: string }, Log>({
      key: 'test.rr.logChecked',
      request: (vars, ctx) => ({ method: 'POST', path: '/tracking/prayers/daily', body: vars, clientId: ctx.clientId }),
      invalidate: () => [LOGS],
      // Not used when the order is kept; here so the reviewer's path (409 then PUT) is the same as in the app
      onConflict: (error, { vars }) =>
        error.code === 'PRAYER_ALREADY_LOGGED' ? { method: 'PUT', path: '/tracking/prayers/daily/srv-2', body: vars } : null,
    });

    it('parked Asr log, Undo, then a new Asr log: the newest log survives on the server', async () => {
      const server = prayerServer();
      const t = setup();
      let down = true;
      t.reply(...Array.from({ length: 50 }, () => (req: Sent) => (down ? s500() : server.handle(req))));
      t.outbox.attach('user-1');
      const first = t.outbox.enqueue(logChecked, { prayerName: 'ASR', status: 'first' });
      await flushPromises();
      await parkHead(t);

      down = false;
      t.outbox.enqueue(deletePrayer, { id: first.clientId }); // Undo: may be on the server, so queued
      t.outbox.enqueue(logChecked, { prayerName: 'ASR', status: 'second' }); // logged again
      await flushPromises();
      // Neither overtakes the parked log
      expect(t.sent).toHaveLength(PARK_AFTER_ATTEMPTS);
      expect(t.outbox.pendingCount).toBe(3);

      await t.outbox.retry({ parked: true }); // reconnect, foreground, Retry or the slow retry
      await flushPromises();
      expect(t.sent.slice(PARK_AFTER_ATTEMPTS).map((s) => `${s.method} ${s.path}`)).toEqual([
        'POST /tracking/prayers/daily',
        'DELETE /tracking/prayers/daily/srv-1',
        'POST /tracking/prayers/daily',
      ]);
      expect([...server.logs.values()]).toEqual([{ id: 'srv-2', prayerName: 'ASR', status: 'second' }]);
      expect(t.outbox.pendingCount).toBe(0);
    });

    it('holds a later edit or delete under a held create’s collection, whatever the method', async () => {
      const t = setup();
      t.reply(...failures(PARK_AFTER_ATTEMPTS));
      t.outbox.attach('user-1');
      t.outbox.enqueue(logOnce, { prayerName: 'ASR', status: 'PRAYED_ON_TIME' });
      await flushPromises();
      await parkHead(t);
      t.outbox.enqueue(updatePrayer, { id: 'srv-9', status: 'MISSED' });
      t.outbox.enqueue(deleteNote, { id: 'n1' }); // another path: goes
      await flushPromises();
      expect(t.sent.slice(PARK_AFTER_ATTEMPTS).map((s) => `${s.method} ${s.path}`)).toEqual(['DELETE /notes/n1']);
      expect(t.outbox.pendingCount).toBe(2);
    });

    // Second re-review N2: the check runs both ways
    it('holds a later write to a collection behind a held write to one of its items', async () => {
      const server = prayerServer();
      server.handle({ method: 'POST', path: '/tracking/prayers/daily', body: { prayerName: 'ASR', status: 'first' }, idempotencyKey: 'k' });
      const t = setup();
      let down = true;
      t.reply(...Array.from({ length: 50 }, () => (req: Sent) => (down ? s500() : server.handle(req))));
      // The app's handler: a second log of the same prayer updates the one the server has
      const relog = defineOfflineMutation<{ prayerName: string; status: string }>({
        key: 'test.rr2.relog',
        request: (vars, ctx) => ({ method: 'POST', path: '/tracking/prayers/daily', body: vars, clientId: ctx.clientId }),
        onConflict: (error, { vars }) => {
          const existing = [...server.logs.values()].find((l) => l.prayerName === vars.prayerName);
          return error.code === 'PRAYER_ALREADY_LOGGED' && existing
            ? { method: 'PUT', path: `/tracking/prayers/daily/${existing.id}`, body: vars }
            : null;
        },
      });
      t.outbox.attach('user-1');
      t.outbox.enqueue(updatePrayer, { id: 'srv-1', status: 'edited' });
      await flushPromises();
      await parkHead(t);

      down = false;
      t.outbox.enqueue(deletePrayer, { id: 'srv-1' }); // held: same path
      t.outbox.enqueue(relog, { prayerName: 'ASR', status: 'second' }); // held: its collection holds srv-1
      await flushPromises();
      expect(t.sent).toHaveLength(PARK_AFTER_ATTEMPTS);
      expect(t.outbox.pendingCount).toBe(3);

      await t.outbox.retry({ parked: true });
      await flushPromises();
      expect(t.sent.slice(PARK_AFTER_ATTEMPTS).map((x) => `${x.method} ${x.path}`)).toEqual([
        'PUT /tracking/prayers/daily/srv-1',
        'DELETE /tracking/prayers/daily/srv-1',
        'POST /tracking/prayers/daily',
      ]);
      expect([...server.logs.values()]).toEqual([{ id: 'srv-2', prayerName: 'ASR', status: 'second' }]);
      expect(t.events.some((e) => e.type === 'rejected')).toBe(false);
      expect(t.outbox.pendingCount).toBe(0);
    });

    it('lets a write to a sibling path go while one item is held', async () => {
      const t = setup();
      t.reply(...Array.from({ length: 20 }, () => (req: Sent) => (req.path.endsWith('/1') ? s500() : {})));
      t.outbox.attach('user-1');
      t.outbox.enqueue(updatePrayer, { id: '1', status: 'edited' });
      t.outbox.enqueue(updatePrayer, { id: '12', status: 'edited' }); // a prefix of the string, not of the path
      t.outbox.enqueue(deleteNote, { id: 'n1' });
      await flushPromises();
      expect(t.sent.map((x) => x.path)).toEqual(['/tracking/prayers/daily/1', '/tracking/prayers/daily/12', '/notes/n1']);
    });

    const deleteNote = defineOfflineMutation<{ id: string }>({
      key: 'test.rr.deleteNote',
      request: ({ id }) => ({ method: 'DELETE', path: `/notes/${id}` }),
    });
  });

  // R3
  describe('the write in flight stays on screen through a refetch', () => {
    it('(a) a just-logged row stays while a refetch lands mid-send, and takes the server’s id when it lands', async () => {
      const t = setup();
      t.queryClient.setQueryData(LOGS, []);
      t.holdSends();
      t.outbox.attach('user-1');
      const { clientId } = t.outbox.enqueue(logOnce, { prayerName: 'ASR', status: 'PRAYED_ON_TIME' });
      await flushPromises();

      // The server hasn't committed it yet when the refetch is read
      await t.queryClient.fetchQuery({ queryKey: LOGS, queryFn: async () => [] });
      expect(rows(t)).toEqual([{ id: clientId, prayerName: 'ASR', status: 'PRAYED_ON_TIME' }]);

      t.pending.shift()?.resolve({ id: 'srv-1', prayerName: 'ASR', status: 'PRAYED_ON_TIME' });
      await flushPromises();
      expect(rows(t)).toEqual([{ id: 'srv-1', prayerName: 'ASR', status: 'PRAYED_ON_TIME' }]);
    });

    it('(a) a create replaced by id shows once when the refetch already had the server’s copy', async () => {
      const t = setup();
      const notes = () => t.queryClient.getQueryData<{ id: string }[]>(['notes'])?.map((n) => n.id);
      t.queryClient.setQueryData(['notes'], []);
      t.holdSends();
      t.outbox.attach('user-1');
      t.outbox.enqueue(addNote, { text: 'hi' });
      await flushPromises();
      await t.queryClient.fetchQuery({ queryKey: ['notes'], queryFn: async () => [{ id: 'srv-1', text: 'hi' }] });
      t.pending.shift()?.resolve({ id: 'srv-1', text: 'hi' });
      await flushPromises();
      expect(notes()).toEqual(['srv-1']);
    });

    it('(b) if the create in flight fails after a refetch, it and every later write show again, in order', async () => {
      const t = setup();
      t.queryClient.setQueryData(LOGS, []);
      t.holdSends();
      t.outbox.attach('user-1');
      const { clientId } = t.outbox.enqueue(logOnce, { prayerName: 'ASR', status: 'orig' });
      await flushPromises();
      t.outbox.enqueue(updatePrayer, { id: clientId, status: 'edited' });
      await t.queryClient.fetchQuery({ queryKey: LOGS, queryFn: async () => [] });
      t.pending.shift()?.reject(net());
      await flushPromises();
      expect(t.outbox.pendingCount).toBe(2);
      expect(rows(t)).toEqual([{ id: clientId, prayerName: 'ASR', status: 'edited' }]);
    });

    it('(b) a create that lands after a refetch keeps the later edit on screen', async () => {
      const t = setup();
      t.queryClient.setQueryData(LOGS, []);
      t.holdSends();
      t.outbox.attach('user-1');
      const { clientId } = t.outbox.enqueue(logOnce, { prayerName: 'ASR', status: 'orig' });
      await flushPromises();
      t.outbox.enqueue(updatePrayer, { id: clientId, status: 'edited' });
      await t.queryClient.fetchQuery({ queryKey: LOGS, queryFn: async () => [] });
      t.pending.shift()?.resolve({ id: 'srv-1', prayerName: 'ASR', status: 'orig' });
      await flushPromises();
      expect(rows(t)).toEqual([{ id: 'srv-1', prayerName: 'ASR', status: 'edited' }]);
      expect(t.sent.at(-1)).toMatchObject({ method: 'PUT', path: '/tracking/prayers/daily/srv-1' });
    });
  });
});

describe('Second re-review fixes', () => {
  const s500 = () => new ApiError(500, 'INTERNAL_SERVER_ERROR', 'bug');

  /** POST /tracking/fasting is "poison": the server fails it every time (a bug one payload triggers). */
  const logFast = defineOfflineMutation<{ day: string }>({
    key: 'test.rr2.fast',
    request: (vars, ctx) => ({ method: 'POST', path: '/tracking/fasting', body: vars, clientId: ctx.clientId }),
  });
  const editFast = defineOfflineMutation<{ id: string; day: string }>({
    key: 'test.rr2.editFast',
    request: ({ id, day }) => ({ method: 'PUT', path: `/tracking/fasting/${id}`, body: { day } }),
  });
  const logSalah = defineOfflineMutation<{ prayerName: string }>({
    key: 'test.rr2.prayer',
    request: (vars, ctx) => ({ method: 'POST', path: '/tracking/prayers/daily', body: vars, clientId: ctx.clientId }),
  });

  /** Fails the poison write forever, accepts everything else. */
  function poisonServer(t: ReturnType<typeof setup>) {
    let n = 0;
    t.reply(
      ...Array.from({ length: 200 }, () => (req: Sent) => {
        if (req.method === 'POST' && req.path === '/tracking/fasting') return s500();
        n += 1;
        return { id: `srv-${n}` };
      })
    );
  }
  const prayerSends = (t: ReturnType<typeof setup>) => t.sent.filter((x) => x.path === '/tracking/prayers/daily').length;

  // N4
  describe('an optimistic updater that throws', () => {
    /** A bad section module: its updater fails on a server id. */
    const fragile = defineOfflineMutation<{ text: string }, { id: string; text: string }>({
      key: 'test.rr2.fragile',
      request: (vars, ctx) => ({ method: 'POST', path: '/notes', body: vars, clientId: ctx.clientId }),
      optimistic: [
        {
          queryKey: () => ['notes'],
          update: (old, vars, ctx) => {
            if (!ctx.clientId.startsWith('local-')) throw new Error('bad updater');
            return [...((old as { id: string }[] | undefined) ?? []).filter((n) => n.id !== ctx.clientId), { id: ctx.clientId, ...vars }];
          },
        },
      ],
    });
    const deleteNote = defineOfflineMutation<{ id: string }>({
      key: 'test.rr2.deleteNote',
      request: ({ id }) => ({ method: 'DELETE', path: `/notes/${id}` }),
    });

    it('can’t leave a create that lands after a refetch half done', async () => {
      const t = setup();
      const rejections: unknown[] = [];
      const onRejection = (reason: unknown) => rejections.push(reason);
      process.on('unhandledRejection', onRejection);
      try {
        t.queryClient.setQueryData(['notes'], []);
        t.holdSends();
        t.outbox.attach('user-1');
        const { entryId, clientId } = t.outbox.enqueue(fragile, { text: 'hi' });
        let answer: unknown = 'waiting';
        void t.outbox.waitFor(entryId as string).then((data) => (answer = data));
        t.outbox.enqueue(deleteNote, { id: 'other' });
        await flushPromises();
        await t.queryClient.fetchQuery({ queryKey: ['notes'], queryFn: async () => [] });

        t.pending.shift()?.resolve({ id: 'srv-1', text: 'hi' });
        await flushPromises();
        await new Promise((resolve) => setImmediate(resolve));

        expect(answer).toEqual({ id: 'srv-1', text: 'hi' });
        expect(t.events.some((e) => e.type === 'sent' && e.entry.clientId === clientId)).toBe(true);
        expect(JSON.parse(t.storage.getString('outbox.v1') ?? '{}').entries).toHaveLength(1);
        // The pass went on to the next write
        expect(t.sent.at(-1)).toMatchObject({ method: 'DELETE', path: '/notes/other' });
        expect(rejections).toEqual([]);
      } finally {
        process.off('unhandledRejection', onRejection);
      }
    });

    it('skips that updater when a refetch lands, and lays the others', async () => {
      const t = setup();
      t.queryClient.setQueryData(['notes'], []);
      let fail = false;
      const flaky = defineOfflineMutation<{ text: string }>({
        key: 'test.rr2.flaky',
        request: (vars, ctx) => ({ method: 'POST', path: '/notes/flaky', body: vars, clientId: ctx.clientId }),
        optimistic: [
          {
            queryKey: () => ['notes'],
            update: (old, vars, ctx) => {
              if (fail) throw new Error('bad updater');
              return [...((old as { id: string }[] | undefined) ?? []), { id: ctx.clientId, ...vars }];
            },
          },
        ],
      });
      t.outbox.enqueue(flaky, { text: 'one' }); // not attached: both stay queued
      const second = t.outbox.enqueue(fragile, { text: 'two' });
      fail = true;
      await t.queryClient.fetchQuery({ queryKey: ['notes'], queryFn: async () => [] });
      expect(t.queryClient.getQueryData(['notes'])).toEqual([{ id: second.clientId, text: 'two' }]);
    });
  });

  // N1
  describe('a write in backoff holds back only what depends on it', () => {
    it('after a foreground unparks a poison write, a new unrelated write is sent at once', async () => {
      const t = setup();
      poisonServer(t);
      t.outbox.attach('user-1');
      t.outbox.enqueue(logFast, { day: '2026-12-16' });
      await flushPromises();
      await t.runFor(10 * 60_000); // parks after PARK_AFTER_ATTEMPTS tries
      expect(t.outbox.parkedCount).toBe(1);

      // The app comes to the foreground (the engine calls retry({ parked: true })): the poison is tried and backs off
      void t.outbox.retry({ parked: true });
      await flushPromises();
      expect(t.outbox.parkedCount).toBe(0);

      t.outbox.enqueue(logSalah, { prayerName: 'ASR' });
      await flushPromises();
      expect(prayerSends(t)).toBe(1);
      expect(t.outbox.pendingCount).toBe(1);

      // A short session later, only the poison is left and it is still kept
      await t.runFor(30_000);
      expect(prayerSends(t)).toBe(1);
      expect(t.outbox.entries.map((e) => e.path)).toEqual(['/tracking/fasting']);
    });

    it('the sign-out drain sends independent writes even when one keeps failing', async () => {
      let online = false;
      const t = setup({ canSend: () => online });
      poisonServer(t);
      t.outbox.attach('user-1');
      // Made offline, so none has been tried yet
      t.outbox.enqueue(logFast, { day: '2026-12-16' });
      t.outbox.enqueue(editFast, { id: 'srv-9', day: '2026-12-17' }); // under the poison's path: must wait for it
      t.outbox.enqueue(logSalah, { prayerName: 'ASR' }); // independent
      t.outbox.enqueue(logSalah, { prayerName: 'MAGHRIB' }); // independent, after the Asr log on the same path
      await flushPromises();
      expect(t.sent).toHaveLength(0);

      online = true;
      const left = await t.outbox.drainForSignOut(4_000);
      expect(t.sent.map((x) => `${x.method} ${x.path} ${JSON.stringify(x.body)}`)).toEqual([
        'POST /tracking/fasting {"day":"2026-12-16"}',
        'POST /tracking/prayers/daily {"prayerName":"ASR"}',
        'POST /tracking/prayers/daily {"prayerName":"MAGHRIB"}',
      ]);
      expect(left).toBe(2); // the poison and the edit that depends on it
    });

    it('never lets a write to the same path overtake one in backoff, and wakes at the earliest backoff', async () => {
      const t = setup();
      let edits = 0;
      // The first edit of item 1 fails once; everything else goes
      t.reply(
        ...Array.from({ length: 20 }, () => (req: Sent) => (req.path.endsWith('/1') && edits++ === 0 ? s500() : {}))
      );
      t.outbox.attach('user-1');
      await flushPromises();
      t.events.length = 0;
      t.outbox.enqueue(updatePrayer, { id: '1', status: 'first' });
      t.outbox.enqueue(updatePrayer, { id: '1', status: 'second' });
      t.outbox.enqueue(deletePrayer, { id: '2' });
      await flushPromises();

      // Item 2 went; the second edit of item 1 waits behind the first
      expect(t.sent.map((x) => `${x.method} ${x.path}`)).toEqual([
        'PUT /tracking/prayers/daily/1',
        'DELETE /tracking/prayers/daily/2',
      ]);
      expect(t.timers.map((x) => x.at)).toEqual([t.now() + 2_000]);
      expect(t.events.some((e) => e.type === 'drained')).toBe(false);

      await t.runFor(2_000);
      expect(t.sent.slice(2).map((x) => (x.body as { status: string }).status)).toEqual(['first', 'second']);
      expect(t.outbox.pendingCount).toBe(0);
      expect(t.events.at(-1)).toEqual({ type: 'drained' });
    });

    it('schedules the next pass for the earliest of several backoffs', async () => {
      const t = setup();
      t.reply(s500(), s500(), s500());
      t.outbox.attach('user-1');
      t.outbox.enqueue(deletePrayer, { id: 'a' }); // fails twice: 2 s, then 4 s
      await flushPromises();
      await t.runFor(2_000); // second failure at 3 000, due again at 7 000
      t.outbox.enqueue(deletePrayer, { id: 'b' }); // fails once at 3 000, due again at 5 000
      await flushPromises();
      expect(t.outbox.entries.map((e) => e.nextAttemptAt)).toEqual([7_000, 5_000]);
      expect(t.timers.map((x) => x.at)).toEqual([5_000]);

      await t.runFor(2_000);
      expect(t.sent.map((x) => x.path.split('/').pop())).toEqual(['a', 'a', 'b', 'b']);
      expect(t.timers.map((x) => x.at)).toEqual([7_000]);
      await t.runFor(2_000);
      expect(t.outbox.pendingCount).toBe(0);
    });
  });
});

describe('Third re-review fixes', () => {
  const s500 = () => new ApiError(500, 'INTERNAL_SERVER_ERROR', 'bug');
  const line = (x: Sent) => `${x.method} ${x.path}`;

  const logFasting = defineOfflineMutation<{ fastingTypeId: string; date: string }>({
    key: 'test.rr3.logFasting',
    request: (vars, ctx) => ({ method: 'POST', path: '/tracking/fasting', body: vars, clientId: ctx.clientId }),
  });
  const deleteFastingType = defineOfflineMutation<{ id: string }>({
    key: 'test.rr3.deleteFastingType',
    request: ({ id }) => ({ method: 'DELETE', path: `/customization/fasting-types/${id}` }),
  });
  const createFastingType = defineOfflineMutation<{ name: string }>({
    key: 'test.rr3.createFastingType',
    request: (vars, ctx) => ({ method: 'POST', path: '/customization/fasting-types', body: vars, clientId: ctx.clientId }),
  });

  // Note 1
  describe('a held write holds a later write to another path that refers to the same resource', () => {
    it('server-id reference: a delete of a fasting type waits for a held log that uses it', async () => {
      const t = setup();
      t.reply(s500()); // the log fails once
      t.outbox.attach('user-1');
      t.outbox.enqueue(logFasting, { fastingTypeId: 'srv-5', date: '2026-12-16' });
      t.outbox.enqueue(deleteFastingType, { id: 'srv-5' });
      t.outbox.enqueue(deleteFastingType, { id: 'srv-6' }); // unrelated: goes on
      await flushPromises();
      expect(t.sent.map(line)).toEqual(['POST /tracking/fasting', 'DELETE /customization/fasting-types/srv-6']);

      await t.runFor(2_000);
      expect(t.sent.slice(2).map(line)).toEqual(['POST /tracking/fasting', 'DELETE /customization/fasting-types/srv-5']);
      expect(t.outbox.pendingCount).toBe(0);
    });

    it('and the other way round: a log waits for a held edit of the type it uses', async () => {
      const t = setup();
      const renameType = defineOfflineMutation<{ id: string; name: string }>({
        key: 'test.rr3.renameType',
        request: ({ id, name }) => ({ method: 'PUT', path: `/customization/fasting-types/${id}`, body: { name } }),
      });
      t.reply(s500());
      t.outbox.attach('user-1');
      t.outbox.enqueue(renameType, { id: 'srv-5', name: 'Monday' });
      t.outbox.enqueue(logFasting, { fastingTypeId: 'srv-5', date: '2026-12-16' });
      await flushPromises();
      expect(t.sent.map(line)).toEqual(['PUT /customization/fasting-types/srv-5']);
      await t.runFor(2_000);
      expect(t.sent.slice(1).map(line)).toEqual(['PUT /customization/fasting-types/srv-5', 'POST /tracking/fasting']);
    });

    it('a log of a type created offline waits for the create, then goes to its server id', async () => {
      const t = setup();
      t.reply(s500(), { id: 'srv-7' });
      t.outbox.attach('user-1');
      const { clientId } = t.outbox.enqueue(createFastingType, { name: 'Ayyam al-Bid' });
      t.outbox.enqueue(logFasting, { fastingTypeId: clientId, date: '2026-12-16' });
      await flushPromises();
      expect(t.sent.map(line)).toEqual(['POST /customization/fasting-types']);
      await t.runFor(2_000);
      expect(t.sent.at(-1)).toMatchObject({ path: '/tracking/fasting', body: { fastingTypeId: 'srv-7' } });
    });

    it('does not hold a write whose body only shares a word with the held one', async () => {
      const t = setup();
      const note = defineOfflineMutation<{ text: string }>({
        key: 'test.rr3.note',
        request: (vars) => ({ method: 'PUT', path: '/notes/today', body: vars }),
      });
      t.reply(s500());
      t.outbox.attach('user-1');
      t.outbox.enqueue(logFasting, { fastingTypeId: 'srv-5', date: '2026-12-16' });
      t.outbox.enqueue(note, { text: 'srv-5 is fasting' }); // mentions it in prose, not as an id
      t.outbox.enqueue(note, { text: '2026-12-16' }); // dates in bodies aren't ids
      await flushPromises();
      expect(t.sent.map(line)).toEqual(['POST /tracking/fasting', 'PUT /notes/today', 'PUT /notes/today']);
    });

    it('keeps writes of one orderGroup in order across endpoints (onboarding, then profile)', async () => {
      const t = setup();
      const onboarding = defineOfflineMutation<{ name: string }>({
        key: 'test.rr3.onboarding',
        orderGroup: 'user',
        request: (vars) => ({ method: 'PUT', path: '/users/onboarding', body: vars }),
      });
      const profile = defineOfflineMutation<{ name: string }>({
        key: 'test.rr3.profile',
        orderGroup: 'user',
        request: (vars) => ({ method: 'PUT', path: '/users/profile', body: vars }),
      });
      t.reply(s500());
      t.outbox.attach('user-1');
      t.outbox.enqueue(onboarding, { name: 'Amina' });
      t.outbox.enqueue(profile, { name: 'Amina K.' });
      t.outbox.enqueue(deletePrayer, { id: 'x' }); // another group: goes on
      await flushPromises();
      expect(t.sent.map(line)).toEqual(['PUT /users/onboarding', 'DELETE /tracking/prayers/daily/x']);
      expect(t.outbox.entries.map((e) => e.group)).toEqual(['user', 'user']);
      await t.runFor(2_000);
      expect(t.sent.slice(2).map((x) => (x.body as { name: string }).name)).toEqual(['Amina', 'Amina K.']);
    });

    it('holds by the ids a definition declares with touchesIds, swapping a local id for the server’s', async () => {
      const t = setup();
      const recount = defineOfflineMutation<{ typeId: string }>({
        key: 'test.rr3.recount',
        touchesIds: (vars) => [vars.typeId],
        request: () => ({ method: 'POST', path: '/tracking/fasting/recount', body: {} }),
      });
      t.reply(s500(), { id: 'srv-8' });
      t.outbox.attach('user-1');
      const { clientId } = t.outbox.enqueue(createFastingType, { name: 'Shawwal' });
      t.outbox.enqueue(recount, { typeId: clientId });
      t.outbox.enqueue(deletePrayer, { id: 'y' });
      await flushPromises();
      expect(t.sent.map(line)).toEqual(['POST /customization/fasting-types', 'DELETE /tracking/prayers/daily/y']);
      expect(t.outbox.entries[1]?.touches).toEqual([clientId]);

      t.holdSends();
      await t.runFor(2_000);
      t.pending.shift()?.resolve({ id: 'srv-8' });
      await flushPromises();
      expect(t.outbox.entries[0]?.touches).toEqual(['srv-8']);
      expect(t.sent.at(-1)).toMatchObject({ path: '/tracking/fasting/recount' });
    });
  });

  // Notes 2 and 6
  describe('a 429, a 503 or a Retry-After holds the whole queue', () => {
    const s429 = (seconds: number | null = 60) => new ApiError(429, 'RATE_LIMITED', 'slow down', seconds);
    const s503 = (seconds: number | null = null) => new ApiError(503, 'OPERATIONAL_ERROR', 'down', seconds);

    it('a 429 holds every write until its Retry-After, and a foreground or reconnect doesn’t skip it', async () => {
      const t = setup();
      t.reply(s429(60));
      t.outbox.attach('user-1');
      t.outbox.enqueue(deletePrayer, { id: 'a' });
      t.outbox.enqueue(deleteFastingType, { id: 'srv-6' }); // unrelated
      await flushPromises();
      expect(t.sent.map(line)).toEqual(['DELETE /tracking/prayers/daily/a']);
      expect(t.timers.map((x) => x.at)).toEqual([t.now() + 60_000]);

      await t.outbox.retry({ parked: true }); // foreground, reconnect
      t.outbox.enqueue(deletePrayer, { id: 'b' }); // a new write waits too
      await t.runFor(59_000);
      expect(t.sent).toHaveLength(1);

      await t.runFor(1_000);
      expect(t.sent.slice(1).map(line)).toEqual([
        'DELETE /tracking/prayers/daily/a',
        'DELETE /customization/fasting-types/srv-6',
        'DELETE /tracking/prayers/daily/b',
      ]);
      expect(t.outbox.pendingCount).toBe(0);
    });

    it('a 503 without Retry-After holds every write for the backoff', async () => {
      const t = setup();
      t.reply(s503());
      t.outbox.attach('user-1');
      t.outbox.enqueue(deletePrayer, { id: 'a' });
      t.outbox.enqueue(deletePrayer, { id: 'b' });
      await flushPromises();
      expect(t.sent).toHaveLength(1);
      await t.runFor(2_000);
      expect(t.sent.slice(1).map((x) => x.path.split('/').pop())).toEqual(['a', 'b']);
    });

    it('any answer with a Retry-After holds every write, and a plain 500 or 408 only its own', async () => {
      const t = setup();
      t.reply(new ApiError(500, 'INTERNAL_SERVER_ERROR', '', 10));
      t.outbox.attach('user-1');
      t.outbox.enqueue(deletePrayer, { id: 'a' });
      t.outbox.enqueue(deleteFastingType, { id: 'srv-6' });
      await flushPromises();
      expect(t.sent).toHaveLength(1);
      await t.runFor(10_000);
      expect(t.outbox.pendingCount).toBe(0);

      t.reply(s500(), new ApiError(408, 'OPERATIONAL_ERROR', ''));
      t.outbox.enqueue(deletePrayer, { id: 'c' });
      t.outbox.enqueue(deleteFastingType, { id: 'srv-7' });
      t.outbox.enqueue(deleteFastingType, { id: 'srv-8' });
      await flushPromises();
      expect(t.sent.slice(3).map((x) => x.path.split('/').pop())).toEqual(['c', 'srv-7', 'srv-8']);
    });

    it('keeps the number of requests flat during a long 503 outage, however long the queue', async () => {
      const t = setup();
      t.reply(...Array.from({ length: 500 }, () => s503()));
      t.outbox.attach('user-1');
      for (let i = 0; i < 10; i++) t.outbox.enqueue(deleteFastingType, { id: `srv-${i}` });
      await flushPromises();
      await t.runFor(5 * 60_000);
      expect(t.sent.length).toBeLessThanOrEqual(PARK_AFTER_ATTEMPTS + 1);
      expect(t.events.filter((e) => e.type === 'failed').length).toBeLessThanOrEqual(PARK_AFTER_ATTEMPTS);
      await t.runFor(5 * 60_000);
      expect(t.sent.length).toBeLessThanOrEqual(2 * PARK_AFTER_ATTEMPTS);

      // The foreground ends a 503's backoff (no wait was named) but tries one write, not all ten
      const before = t.sent.length;
      await t.outbox.retry({ parked: true });
      expect(t.sent.length - before).toBe(1);
      expect(t.outbox.pendingCount).toBe(10);
    });

    it('a retry skips a 503’s backoff, but not a wait the server named', async () => {
      const t = setup();
      t.reply(s503(), s503(30));
      t.outbox.attach('user-1');
      t.outbox.enqueue(deletePrayer, { id: 'a' });
      t.outbox.enqueue(deleteFastingType, { id: 'srv-6' });
      await flushPromises();
      expect(t.sent).toHaveLength(1);

      await t.outbox.retry(); // e.g. reconnect: the 503 named no wait, so try again now
      expect(t.sent).toHaveLength(2);
      await t.outbox.retry({ parked: true }); // the second 503 asked for 30 s
      await t.runFor(29_000);
      expect(t.sent).toHaveLength(2);
      await t.runFor(1_000);
      expect(t.sent.slice(2).map(line)).toEqual(['DELETE /tracking/prayers/daily/a', 'DELETE /customization/fasting-types/srv-6']);
    });

    it('keeps the hold across a restart', async () => {
      const storage = memoryStorage();
      const t = setup({ storage });
      t.reply(s429(120));
      t.outbox.attach('user-1');
      t.outbox.enqueue(deletePrayer, { id: 'a' });
      await flushPromises();
      t.outbox.dispose();

      const sent: string[] = [];
      let now = t.now() + 30_000;
      const timers: { fn: () => void; at: number }[] = [];
      const again = new Outbox({
        storage,
        queryClient: t.queryClient,
        now: () => now,
        setTimer: (fn, ms) => timers.push({ fn, at: now + ms }),
        clearTimer: () => undefined,
        send: async (req) => void sent.push(req.path),
      });
      again.attach('user-1');
      await flushPromises();
      expect(sent).toEqual([]);
      expect(timers.map((x) => x.at)).toEqual([t.now() + 120_000]);
      now = t.now() + 120_000;
      timers[0]?.fn();
      await flushPromises();
      expect(sent).toEqual(['/tracking/prayers/daily/a']);
      again.dispose();
    });

    it('never waits past the longest hold when the clock moved back since the hold was set', async () => {
      const storage = memoryStorage();
      const t = setup({ storage });
      t.reply(s429(120));
      t.outbox.attach('user-1');
      t.outbox.enqueue(deletePrayer, { id: 'a' });
      await flushPromises();
      t.outbox.dispose();

      // The phone's clock was a day fast and has been corrected.
      const now = t.now() - 86_400_000;
      const timers: number[] = [];
      const again = new Outbox({
        storage,
        queryClient: t.queryClient,
        now: () => now,
        setTimer: (_fn, ms) => void timers.push(ms),
        clearTimer: () => undefined,
        send: async () => undefined,
      });
      again.attach('user-1');
      await flushPromises();
      expect(timers.length).toBeGreaterThan(0);
      expect(Math.max(...timers)).toBeLessThanOrEqual(ASKED_WAIT_MAX_MS);
      again.dispose();
    });

    it('sign-out still makes its one last try during a hold', async () => {
      const t = setup();
      t.reply(s429(600));
      t.outbox.attach('user-1');
      t.outbox.enqueue(deletePrayer, { id: 'a' });
      t.outbox.enqueue(deletePrayer, { id: 'b' });
      await flushPromises();
      expect(t.sent).toHaveLength(1);
      const left = await t.outbox.drainForSignOut(4_000);
      expect(t.sent).toHaveLength(3);
      expect(left).toBe(0);
    });
  });

  // Note 7
  describe('an optimistic updater that throws', () => {
    const SUMMARY = ['summary'] as const;
    const OTHER = ['other'] as const;
    const buggy = defineOfflineMutation<{ prayerName: string; status: string }>({
      key: 'test.rr3.buggy',
      request: (vars) => ({ method: 'POST', path: '/tracking/prayers/daily', body: vars }),
      optimistic: [
        { queryKey: () => LOGS, update: (old, vars) => [...((old as Log[] | undefined) ?? []), { id: 'x', ...vars }] },
        {
          queryKey: () => OTHER,
          update: () => {
            throw new Error('bug');
          },
        },
        {
          queryKey: () => {
            throw new Error('bug in the key');
          },
          update: (old) => old,
        },
        { queryKey: () => SUMMARY, update: (old) => ((old as number | undefined) ?? 0) + 1 },
      ],
      invalidate: () => [LOGS],
    });

    it('is skipped: mutate doesn’t throw, the others apply, the write is queued and a refetch shows the same', async () => {
      const t = setup();
      t.queryClient.setQueryData(LOGS, []);
      t.queryClient.setQueryData(SUMMARY, 0);
      t.queryClient.setQueryData(OTHER, 'as it was');
      t.outbox.attach('user-1');
      t.outbox.detach();

      expect(() => t.outbox.enqueue(buggy, { prayerName: 'ASR', status: 'PRAYED_ON_TIME' })).not.toThrow();
      expect(t.outbox.pendingCount).toBe(1);
      expect(t.queryClient.getQueryData(LOGS)).toEqual([{ id: 'x', prayerName: 'ASR', status: 'PRAYED_ON_TIME' }]);
      expect(t.queryClient.getQueryData(SUMMARY)).toBe(1);
      expect(t.queryClient.getQueryData(OTHER)).toBe('as it was');

      await t.queryClient.fetchQuery({ queryKey: LOGS, queryFn: async () => [] });
      expect(t.queryClient.getQueryData(LOGS)).toEqual([{ id: 'x', prayerName: 'ASR', status: 'PRAYED_ON_TIME' }]);

      t.outbox.attach('user-1');
      await flushPromises();
      expect(t.sent.map(line)).toEqual(['POST /tracking/prayers/daily']);
    });

    it('a definition that throws before the cache changes leaves nothing applied and nothing queued', () => {
      const t = setup();
      t.queryClient.setQueryData(LOGS, []);
      const badInvalidate = defineOfflineMutation<{ prayerName: string; status: string }>({
        key: 'test.rr3.badInvalidate',
        request: (vars) => ({ method: 'POST', path: '/tracking/prayers/daily', body: vars }),
        optimistic: [{ queryKey: () => LOGS, update: (old, vars) => [...((old as Log[] | undefined) ?? []), { id: 'x', ...vars }] }],
        invalidate: () => {
          throw new Error('bug');
        },
      });
      expect(() => t.outbox.enqueue(badInvalidate, { prayerName: 'ASR', status: 'PRAYED_ON_TIME' })).toThrow('bug');
      expect(t.queryClient.getQueryData(LOGS)).toEqual([]);
      expect(t.outbox.pendingCount).toBe(0);
    });
  });

  // Note 3
  describe('refreshing what got through while another write backs off', () => {
    const OTHER = ['other'] as const;
    const editType = defineOfflineMutation<{ id: string; name: string }>({
      key: 'test.rr3.editType',
      request: ({ id, name }) => ({ method: 'PUT', path: `/customization/fasting-types/${id}`, body: { name } }),
      invalidate: () => [OTHER],
    });
    const invalidated = (spy: jest.SpyInstance) => spy.mock.calls.map(([filters]) => (filters as { queryKey: unknown }).queryKey);

    it('refreshes a sent write’s queries at once when no pending write touches them', async () => {
      const t = setup();
      const spy = jest.spyOn(t.queryClient, 'invalidateQueries');
      t.reply(s500()); // the edit of the type fails, and backs off for 2 s
      t.outbox.attach('user-1');
      await flushPromises();
      t.events.length = 0;
      t.outbox.enqueue(editType, { id: 'srv-6', name: 'Monday' });
      t.outbox.enqueue(deletePrayer, { id: 'srv-1' }); // unrelated, goes
      await flushPromises();
      expect(t.sent.map(line)).toEqual(['PUT /customization/fasting-types/srv-6', 'DELETE /tracking/prayers/daily/srv-1']);
      expect(invalidated(spy)).toEqual([LOGS]);
      expect(t.events.some((e) => e.type === 'drained')).toBe(false);

      await t.runFor(2_000);
      expect(t.outbox.pendingCount).toBe(0);
      expect(invalidated(spy)).toEqual([LOGS, OTHER]); // LOGS isn't refreshed twice
      expect(t.events.at(-1)).toEqual({ type: 'drained' });
    });

    it('keeps waiting for the drain when a pending write touches the same query', async () => {
      const t = setup();
      const spy = jest.spyOn(t.queryClient, 'invalidateQueries');
      t.reply(s500());
      t.outbox.attach('user-1');
      t.outbox.enqueue(updatePrayer, { id: 'srv-1', status: 'PRAYED_LATE' }); // fails, backs off; its updater is on LOGS
      t.outbox.enqueue(deletePrayer, { id: 'srv-2' }); // unrelated path, goes
      await flushPromises();
      expect(t.sent).toHaveLength(2);
      expect(invalidated(spy)).toEqual([]);

      await t.runFor(2_000);
      expect(invalidated(spy)).toEqual([LOGS]);
    });
  });
});
