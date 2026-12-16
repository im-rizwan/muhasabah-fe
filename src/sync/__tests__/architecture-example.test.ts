/**
 * Runs the prayer example in docs/ARCHITECTURE.md ("Reading" and "Saving"),
 * exactly as written there, against a fake of the backend's prayer endpoints
 * (track-your-life src/modules/tracking): a paginated list, one log per
 * prayer slot and day (Zuhr and Jumu'ah share one), 409 PRAYER_ALREADY_LOGGED.
 * Section modules copy that example, so it has to work.
 */
import { readFileSync } from 'fs';
import { join } from 'path';
import { QueryClient, type QueryKey } from '@tanstack/react-query';
import ts from 'typescript';
import { ApiError } from '@/api/errors';
import type { Paginated } from '@/api/types';
import { memoryStorage } from '@/services/kv-storage';
import { Outbox } from '../outbox';
import { __clearDefinitionsForTests, defineOfflineMutation } from '../registry';
import type { OfflineMutationDefinition, OutboxRequest } from '../types';

const DOC = readFileSync(join(__dirname, '../../../docs/ARCHITECTURE.md'), 'utf8');

/** The ```ts block of the doc whose first line is `// <file>`. */
function block(file: string): string {
  const found = [...DOC.matchAll(/```ts\n([\s\S]*?)```/g)].map((m) => m[1] ?? '').find((code) => code.startsWith(`// ${file}\n`));
  if (!found) throw new Error(`docs/ARCHITECTURE.md has no ts block for ${file}`);
  return found;
}

/** Compiles a doc block as TypeScript and runs it as a module, with `modules` for its imports. */
function run(source: string, modules: Record<string, unknown>): Record<string, unknown> {
  const { outputText, diagnostics } = ts.transpileModule(source, {
    reportDiagnostics: true,
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true },
  });
  expect(diagnostics ?? []).toEqual([]);
  const module = { exports: {} as Record<string, unknown> };
  const requireDoc = (id: string) => {
    if (!(id in modules)) throw new Error(`The doc example imports ${id}, which this test doesn't provide`);
    return modules[id];
  };
  new Function('require', 'module', 'exports', outputText)(requireDoc, module, module.exports);
  return module.exports;
}

// ---------------------------------------------------------------------------
// A fake of the backend's daily prayer endpoints
// ---------------------------------------------------------------------------

type PrayerName = 'FAJR' | 'ZUHR' | 'ASR' | 'MAGHRIB' | 'ISHA' | 'JUMMAH';
interface Row {
  id: string;
  prayerName: PrayerName;
  prayerStatusId: string;
  prayerLocationId: string | null;
  khushuRating: number | null;
  date: string;
  notes: string | null;
  prayerStatus: { id: string; name: string };
  prayerLocation: null;
}

const slot = (name: PrayerName) => (name === 'ZUHR' || name === 'JUMMAH' ? 'ZUHR_OR_JUMMAH' : name);

function backend() {
  const rows = new Map<string, Row>();
  let next = 1;
  const day = (row: Row) => row.date.slice(0, 10);
  const conflict = (name: PrayerName, date: string, except?: string) =>
    [...rows.values()].some((r) => r.id !== except && day(r) === date && slot(r.prayerName) === slot(name));
  const refuse = () => new ApiError(409, 'PRAYER_ALREADY_LOGGED', 'This prayer is already logged for this date');

  return {
    rows,
    add(prayerName: PrayerName, date: string): Row {
      const row: Row = {
        id: `srv-${next++}`,
        prayerName,
        prayerStatusId: 'status-on-time',
        prayerLocationId: null,
        khushuRating: null,
        date: `${date}T00:00:00.000Z`,
        notes: null,
        prayerStatus: { id: 'status-on-time', name: 'PRAYED_ON_TIME' },
        prayerLocation: null,
      };
      rows.set(row.id, row);
      return row;
    },
    /** GET /tracking/prayers/daily: tracking.repository.ts findDailyPrayerLogs + paginate. */
    list(params: { startDate?: string; endDate?: string; page?: number; limit?: number }): Paginated<Row> {
      const page = params.page ?? 1;
      const limit = params.limit ?? 20;
      const all = [...rows.values()]
        .filter((r) => (!params.startDate || day(r) >= params.startDate) && (!params.endDate || day(r) <= params.endDate))
        .reverse();
      return { items: all.slice((page - 1) * limit, page * limit), total: all.length, page, totalPages: Math.ceil(all.length / limit), limit };
    },
    /** The writes, as the outbox sends them (resolves with the envelope's `data`). */
    async write(req: OutboxRequest): Promise<unknown> {
      const id = req.path.match(/^\/tracking\/prayers\/daily\/([^/]+)$/)?.[1];
      if (req.method === 'POST' && req.path === '/tracking/prayers/daily') {
        const body = req.body as { prayerName: PrayerName; prayerStatusId: string; date: string };
        if (body.prayerName === 'JUMMAH' && new Date(`${body.date}T00:00:00.000Z`).getUTCDay() !== 5) {
          throw new ApiError(400, 'JUMMAH_NOT_FRIDAY', "Jumu'ah can only be logged on a Friday");
        }
        if (conflict(body.prayerName, body.date)) throw refuse();
        const row = this.add(body.prayerName, body.date);
        row.prayerStatusId = body.prayerStatusId;
        return row;
      }
      const row = id ? rows.get(id) : undefined;
      if (!row) throw new ApiError(404, 'NOT_FOUND', 'Daily prayer log not found');
      if (req.method === 'DELETE') {
        rows.delete(row.id);
        return null;
      }
      const body = req.body as { prayerName?: PrayerName; prayerStatusId?: string };
      if (body.prayerName && body.prayerName !== row.prayerName && conflict(body.prayerName, day(row), row.id)) throw refuse();
      Object.assign(row, body);
      return row;
    },
  };
}

// ---------------------------------------------------------------------------

const FRIDAY = '2026-12-18';
const net = () => new ApiError(0, 'NETWORK_ERROR', 'Network Error');

function setup() {
  const server = backend();
  const sent: string[] = [];
  let online = true;
  const api = {
    get: async (url: string, config?: { params?: Record<string, string> }) => {
      if (!online) throw net();
      expect(url).toBe('/tracking/prayers/daily');
      return server.list(config?.params ?? {});
    },
  };
  const prayers = run(block('src/api/prayers.ts'), { './client': { api } });
  const mutations = run(block('src/features/prayers/mutations.ts'), {
    '@/api/prayers': prayers,
    '@/sync': { defineOfflineMutation },
  });
  const prayerKeys = prayers.prayerKeys as { daily: (date: string) => QueryKey };
  const prayersApi = prayers.prayersApi as { daily: (date: string) => Promise<Paginated<Row>> };

  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  const outbox = new Outbox({
    storage: memoryStorage(),
    queryClient,
    canSend: () => online,
    setTimer: () => null,
    clearTimer: () => undefined,
    send: async (req) => {
      sent.push(`${req.method} ${req.path}`);
      if (!online) throw net();
      return server.write(req);
    },
  });
  const events: string[] = [];
  outbox.subscribe((e) => events.push(e.type));
  outbox.attach('user-1');

  const day = (date: string) => queryClient.getQueryData<Paginated<Row>>(prayerKeys.daily(date));
  const refetch = (date: string) =>
    queryClient.fetchQuery({ queryKey: prayerKeys.daily(date), queryFn: () => prayersApi.daily(date), staleTime: 0 });

  return {
    server,
    sent,
    events,
    outbox,
    day,
    refetch,
    setOnline: (value: boolean) => {
      online = value;
    },
    logPrayer: mutations.logPrayer as OfflineMutationDefinition<{ date: string; prayerName: PrayerName; prayerStatusId: string }>,
    clearPrayer: mutations.clearPrayer as OfflineMutationDefinition<{ date: string; id: string }>,
  };
}

async function settle(): Promise<void> {
  for (let i = 0; i < 5; i++) await new Promise((resolve) => setTimeout(resolve, 0));
}

beforeAll(() => jest.spyOn(console, 'warn').mockImplementation(() => undefined));
afterEach(() => __clearDefinitionsForTests());

it('uses the backend’s prayer names', () => {
  expect(block('src/api/prayers.ts')).toContain("'FAJR' | 'ZUHR' | 'ASR' | 'MAGHRIB' | 'ISHA' | 'JUMMAH'");
  expect(DOC).not.toMatch(/DHUHR/);
});

it('logs a prayer into the paginated day, keeps it through refetches, and takes the server’s id once sent', async () => {
  const t = setup();
  await t.refetch(FRIDAY);
  expect(t.day(FRIDAY)).toMatchObject({ items: [], total: 0, page: 1 });

  t.setOnline(false);
  const { clientId } = t.outbox.enqueue(t.logPrayer, { date: FRIDAY, prayerName: 'ASR', prayerStatusId: 'status-on-time' });
  expect(t.day(FRIDAY)?.items.map((l) => [l.id, l.prayerName])).toEqual([[clientId, 'ASR']]);
  expect(t.day(FRIDAY)?.total).toBe(1);

  // Online again, the list is refetched before the write goes: still exactly one Asr
  t.setOnline(true);
  await t.refetch(FRIDAY);
  expect(t.day(FRIDAY)?.items.map((l) => l.prayerName)).toEqual(['ASR']);
  expect(t.day(FRIDAY)?.total).toBe(1);

  await t.outbox.retry();
  await settle();
  const [saved] = [...t.server.rows.values()];
  expect(saved).toMatchObject({ prayerName: 'ASR' });
  expect(t.day(FRIDAY)?.items.map((l) => l.id)).toEqual([saved?.id]);
  expect(t.outbox.pendingCount).toBe(0);
});

it('Friday: Jumu’ah logged offline while Zuhr was logged elsewhere updates that log instead', async () => {
  const t = setup();
  const zuhr = t.server.add('ZUHR', FRIDAY); // from another device
  await t.refetch(FRIDAY);

  t.setOnline(false);
  t.outbox.enqueue(t.logPrayer, { date: FRIDAY, prayerName: 'JUMMAH', prayerStatusId: 'status-on-time' });
  // One slot: Jumu'ah takes Zuhr's place on screen, the count doesn't change
  expect(t.day(FRIDAY)?.items.map((l) => l.prayerName)).toEqual(['JUMMAH']);
  expect(t.day(FRIDAY)?.total).toBe(1);

  t.setOnline(true);
  await t.outbox.retry();
  await settle();
  expect(t.sent.slice(-2)).toEqual(['POST /tracking/prayers/daily', `PUT /tracking/prayers/daily/${zuhr.id}`]);
  expect([...t.server.rows.values()].map((r) => [r.id, r.prayerName])).toEqual([[zuhr.id, 'JUMMAH']]);
  expect(t.day(FRIDAY)?.items.map((l) => [l.id, l.prayerName])).toEqual([[zuhr.id, 'JUMMAH']]);
  expect(t.events).not.toContain('rejected');
});

it('keeps the log when the conflict handler’s lookup fails, and logs it again if the other log was deleted', async () => {
  const t = setup();
  const asr = t.server.add('ASR', FRIDAY);
  t.setOnline(false);
  t.outbox.enqueue(t.logPrayer, { date: FRIDAY, prayerName: 'ASR', prayerStatusId: 'status-late' });

  // The POST reaches the server and is refused, but the lookup can't get through
  t.setOnline(true);
  const flaky = jest.spyOn(t.server, 'list').mockImplementationOnce(() => {
    throw net();
  });
  await t.outbox.retry();
  await settle();
  expect(t.outbox.pendingCount).toBe(1);
  expect(t.events).not.toContain('rejected');
  flaky.mockRestore();

  // Meanwhile the other log was deleted: the handler sends the log again
  t.server.rows.delete(asr.id);
  t.server.add('FAJR', FRIDAY);
  const post = jest.spyOn(t.server, 'write');
  post.mockImplementationOnce(async () => {
    throw new ApiError(409, 'PRAYER_ALREADY_LOGGED', 'already');
  });
  await t.outbox.retry();
  await settle();
  expect([...t.server.rows.values()].map((r) => [r.prayerName, r.prayerStatusId])).toEqual([
    ['FAJR', 'status-on-time'],
    ['ASR', 'status-late'],
  ]);
  expect(t.outbox.pendingCount).toBe(0);
});

it('Undo of a sent log deletes it on the server and from the day', async () => {
  const t = setup();
  await t.refetch(FRIDAY);
  const { clientId } = t.outbox.enqueue(t.logPrayer, { date: FRIDAY, prayerName: 'MAGHRIB', prayerStatusId: 'status-on-time' });
  await settle();
  t.outbox.enqueue(t.clearPrayer, { date: FRIDAY, id: clientId });
  expect(t.day(FRIDAY)).toMatchObject({ items: [], total: 0 });
  await settle();
  expect(t.sent.at(-1)).toBe('DELETE /tracking/prayers/daily/srv-1');
  expect(t.server.rows.size).toBe(0);
});

it('its updaters are idempotent: laid twice, the day is the same as laid once', () => {
  const t = setup();
  const log = t.logPrayer.optimistic?.[0];
  const clear = t.clearPrayer.optimistic?.[0];
  const vars = { date: FRIDAY, prayerName: 'JUMMAH' as const, prayerStatusId: 's' };
  const ctx = { clientId: 'local-1' };
  t.server.add('ZUHR', FRIDAY);
  const withZuhr = t.server.list({});
  const once = log?.update(withZuhr, vars, ctx);
  expect(log?.update(once, vars, ctx)).toEqual(once);
  expect(log?.update(undefined, vars, ctx)).toMatchObject({ items: [{ id: 'local-1' }], total: 1 });
  const cleared = clear?.update(once, { date: FRIDAY, id: 'local-1' }, ctx);
  expect(clear?.update(cleared, { date: FRIDAY, id: 'local-1' }, ctx)).toEqual(cleared);
  expect(cleared).toMatchObject({ items: [], total: 0 });
});
