import { QueryClient, QueryObserver } from '@tanstack/react-query';
import { ApiError } from '@/api/errors';
import { memoryStorage, type KeyValueStorage } from '@/services/kv-storage';
import { backoffDelay, BACKOFF_MAX_MS, classifyFailure } from '../classify';
import { Outbox } from '../outbox';
import { __clearDefinitionsForTests, defineOfflineMutation } from '../registry';
import type { OutboxEvent, OutboxRequest } from '../types';

type Sent = OutboxRequest & { idempotencyKey: string };
type Reply = unknown | ApiError | ((req: Sent) => unknown);

interface Log {
  id: string;
  prayerName: string;
  status: string;
}

const LOGS = ['prayers', 'list'] as const;

/** A queue wired to a fake server and a hand-cranked clock. */
function setup(options: { storage?: KeyValueStorage; queryClient?: QueryClient } = {}) {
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

  it('backs off exponentially, capped, and waits at least as long as a 429 asks', () => {
    const mid = () => 0.5; // no jitter
    expect(backoffDelay(1, undefined, mid)).toBe(2_000);
    expect(backoffDelay(2, undefined, mid)).toBe(4_000);
    expect(backoffDelay(3, undefined, mid)).toBe(8_000);
    expect(backoffDelay(30, undefined, mid)).toBe(BACKOFF_MAX_MS);
    expect(backoffDelay(1, new ApiError(429, 'RATE_LIMITED', '', 120), mid)).toBe(120_000);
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
    const { clientId } = t.outbox.enqueue(logPrayer, { prayerName: 'ASR', status: 'PRAYED_ON_TIME' }); // still queued
    expect(t.queryClient.getQueryData<Log[]>(LOGS)).toEqual([
      { id: 'srv-fajr', prayerName: 'FAJR', status: 'MISSED' },
      { id: clientId, prayerName: 'ASR', status: 'PRAYED_ON_TIME' },
    ]);

    await flushPromises();
    t.pending.shift()?.reject(new ApiError(404, 'NOT_FOUND', 'gone'));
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
    t.reply(new ApiError(503, 'OPERATIONAL_ERROR', ''));
    t.outbox.attach('user-1');
    t.outbox.enqueue(deletePrayer, { id: 'a' });
    t.outbox.enqueue(deletePrayer, { id: 'b' });
    await flushPromises();

    t.reply({}, {});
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
