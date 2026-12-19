import { AxiosError, type AxiosAdapter, type InternalAxiosRequestConfig } from 'axios';
import { holdsWholeQueue } from '@/sync/classify';
import { tokenStore } from '@/services/tokens';
import { __setAdapterForTests, api, DEFAULT_TIMEOUT_MS, PUBLIC, WAKE_TIMEOUT_MS, warmUp } from '../client';
import { ApiError } from '../errors';
import { __setValidationModeForTests } from '../validation';
import {
  __resetWakeForTests,
  COLD_AFTER_MS,
  isServerCold,
  noteServerAnswered,
  onServerAwake,
  shouldWaitForWake,
  SLOW_AFTER_MS,
  useServerWake,
  waitForWake,
  WAKE_PING_GAP_MS,
  watchRequest,
  type PingResult,
} from '../wake';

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
jest.mock('@/services/user-agent', () => ({ buildUserAgent: () => 'Muhasabah/1.0 (Pixel 8; Android 15)' }));

// The client's own mechanics, with stand-in answers: the response contract
// is tested in validation.test.ts and against the real API in e2e/.
beforeAll(() => __setValidationModeForTests('off'));
afterAll(() => __setValidationModeForTests('default'));

type Reply =
  | { status: number; data?: unknown; headers?: Record<string, string> }
  | { network: true }
  | { timeout: true };
type Route = (config: InternalAxiosRequestConfig) => Reply | Promise<Reply>;

/** A fake Render: records each request (path, method, timeout) and answers from `route`. */
function fakeRender(route: Route) {
  const calls: { url: string; method: string; timeout: number | undefined }[] = [];
  const adapter: AxiosAdapter = async (config) => {
    calls.push({ url: config.url ?? '', method: (config.method ?? 'get').toUpperCase(), timeout: config.timeout });
    const reply = await route(config);
    if ('network' in reply) throw new AxiosError('Network Error', 'ERR_NETWORK', config);
    if ('timeout' in reply) throw new AxiosError('timeout exceeded', 'ECONNABORTED', config);
    const response = { status: reply.status, statusText: '', data: reply.data, headers: reply.headers ?? {}, config };
    if (reply.status >= 400) throw new AxiosError('fail', undefined, config, undefined, response);
    return response;
  };
  __setAdapterForTests(adapter);
  return calls;
}

const ok = (data: unknown = {}): Reply => ({ status: 200, data: { success: true, data } });
const health: Reply = { status: 200, data: { status: 'ok' }, headers: { 'content-type': 'application/json' } };
/** What Render's proxy sends while the instance starts: no envelope from our API. */
const proxy = (status = 503): Reply => ({ status, data: '', headers: { 'content-type': 'text/plain' } });
const renderPage: Reply = { status: 200, data: '<html>Service waking up</html>', headers: { 'content-type': 'text/html; charset=utf-8' } };

beforeEach(async () => {
  __resetWakeForTests();
  await tokenStore.set({ accessToken: 'access-1', refreshToken: 'refresh-1' });
});

afterEach(() => {
  jest.useRealTimers();
});

describe('wake state', () => {
  it('counts the server as cold until it answers, and again after a long quiet', () => {
    expect(isServerCold()).toBe(true);
    noteServerAnswered(1_000);
    expect(isServerCold(1_000 + COLD_AFTER_MS)).toBe(false);
    expect(isServerCold(1_000 + COLD_AFTER_MS + 1)).toBe(true);
  });

  it('says "waking" only once a request to a cold server has been out a while, and stops when it answers', () => {
    jest.useFakeTimers();
    const done = watchRequest();
    jest.advanceTimersByTime(SLOW_AFTER_MS - 1);
    expect(useServerWake.getState().waking).toBe(false);
    jest.advanceTimersByTime(1);
    expect(useServerWake.getState().waking).toBe(true);
    noteServerAnswered();
    expect(useServerWake.getState().waking).toBe(false);
    done();
  });

  it('never says "waking" for a request to a server that just answered', () => {
    jest.useFakeTimers();
    noteServerAnswered();
    watchRequest();
    jest.advanceTimersByTime(SLOW_AFTER_MS * 3);
    expect(useServerWake.getState().waking).toBe(false);
  });

  it('tells listeners when a cold server answers, not on every answer', () => {
    const listener = jest.fn();
    const stop = onServerAwake(listener);
    noteServerAnswered(1_000);
    noteServerAnswered(2_000);
    expect(listener).toHaveBeenCalledTimes(1);
    noteServerAnswered(2_000 + COLD_AFTER_MS + 1);
    expect(listener).toHaveBeenCalledTimes(2);
    stop();
    noteServerAnswered(10 * COLD_AFTER_MS);
    expect(listener).toHaveBeenCalledTimes(2);
  });

  it('pings until the server is up, shares one wait between requests, and says "waking" meanwhile', async () => {
    jest.useFakeTimers();
    const answers: PingResult[] = ['waking', 'waking', 'awake'];
    const ping = jest.fn(async () => answers.shift() ?? 'awake');
    const first = waitForWake(ping);
    const second = waitForWake(ping);
    expect(second).toBe(first);
    expect(useServerWake.getState().waking).toBe(true);
    await jest.advanceTimersByTimeAsync(WAKE_PING_GAP_MS * 2);
    await expect(first).resolves.toBe(true);
    expect(ping).toHaveBeenCalledTimes(3);
    expect(useServerWake.getState().waking).toBe(false);
  });

  it('stops waiting when the server cannot be reached at all, and doesn’t wait again for a while', async () => {
    const ping = jest.fn(async (): Promise<PingResult> => 'unreachable');
    await expect(waitForWake(ping)).resolves.toBe(false);
    expect(shouldWaitForWake()).toBe(false);
  });
});

describe('requests to a sleeping server', () => {
  it('gives a cold server the long timeout and a warm one the usual', async () => {
    const calls = fakeRender(() => ok());
    await api.get('/users/profile');
    await api.get('/users/profile');
    expect(calls.map((c) => c.timeout)).toEqual([WAKE_TIMEOUT_MS, DEFAULT_TIMEOUT_MS]);
  });

  it('waits out the proxy’s 503 with a /health ping and sends the request once more', async () => {
    let woke = false;
    const calls = fakeRender((c) => {
      if (c.url === '/health') {
        woke = true;
        return health;
      }
      return woke ? ok({ id: 'u1' }) : proxy(503);
    });
    await expect(api.get('/auth/session')).resolves.toEqual({ id: 'u1' });
    expect(calls.map((c) => c.url)).toEqual(['/auth/session', '/health', '/auth/session']);
    expect(isServerCold()).toBe(false);
  });

  it('waits out a 502 and Render’s own HTML page too', async () => {
    for (const first of [proxy(502), proxy(504), renderPage]) {
      __resetWakeForTests();
      let woke = false;
      fakeRender((c) => {
        if (c.url === '/health') {
          woke = true;
          return health;
        }
        return woke ? ok('fine') : first;
      });
      await expect(api.get('/users/profile')).resolves.toBe('fine');
    }
  });

  it('lets sign-in wait for the server instead of failing', async () => {
    let woke = false;
    const calls = fakeRender((c) => {
      if (c.url === '/health') {
        woke = true;
        return health;
      }
      return woke ? ok({ tokens: {} }) : proxy(503);
    });
    await expect(api.post('/auth/login', { email: 'a@b.co', password: 'x' }, PUBLIC)).resolves.toEqual({ tokens: {} });
    expect(calls.map((c) => `${c.method} ${c.url}`)).toEqual(['POST /auth/login', 'GET /health', 'POST /auth/login']);
  });

  it('never resends a write without an Idempotency-Key after a 502 or 504 (the server may have handled it)', async () => {
    for (const first of [proxy(502), proxy(504)]) {
      __resetWakeForTests();
      const calls = fakeRender((c) => (c.url === '/health' ? health : first));
      await expect(api.post('/auth/login', { email: 'a@b.co', password: 'x' }, PUBLIC)).rejects.toMatchObject({ code: 'SERVER_WAKING' });
      expect(calls.map((c) => `${c.method} ${c.url}`)).toEqual(['POST /auth/login']);
    }
  });

  it('keeps pinging while the proxy still answers for the server', async () => {
    jest.useFakeTimers();
    let pings = 0;
    const calls = fakeRender((c) => {
      if (c.url === '/health') return ++pings < 3 ? proxy(503) : health;
      return pings >= 3 ? ok('up') : proxy(503);
    });
    const result = api.get('/users/profile');
    await jest.advanceTimersByTimeAsync(WAKE_PING_GAP_MS * 3);
    await expect(result).resolves.toBe('up');
    expect(calls.filter((c) => c.url === '/health')).toHaveLength(3);
  });

  it('treats our own 503 (with its error envelope) as a real answer, never a wake', async () => {
    const calls = fakeRender(() => ({ status: 503, data: { success: false, error: { code: 'PRAYER_TIMES_UNAVAILABLE', message: 'down' } } }));
    const error = await api.get('/prayer-times/today').catch((e) => e);
    expect(error).toMatchObject({ status: 503, code: 'PRAYER_TIMES_UNAVAILABLE' });
    expect(calls).toHaveLength(1);
  });

  it('doesn’t wait when the server answered lately: a 503 then is an outage, held by the outbox as one', async () => {
    noteServerAnswered();
    const calls = fakeRender(() => proxy(503));
    const error = (await api.post('/tracking/prayers/daily', {}).catch((e: unknown) => e)) as ApiError;
    expect(calls).toHaveLength(1);
    expect(error).toBeInstanceOf(ApiError);
    expect(error.isWaking).toBe(false);
    expect(holdsWholeQueue(error)).toBe('outage');
  });

  it('when the server can’t be reached during the wait, fails calmly as SERVER_WAKING and keeps writes held', async () => {
    const calls = fakeRender((c) => (c.url === '/health' ? { network: true } : proxy(503)));
    const error = (await api.post('/tracking/prayers/daily', {}).catch((e: unknown) => e)) as ApiError;
    expect(calls.map((c) => c.url)).toEqual(['/tracking/prayers/daily', '/health']);
    expect(error).toMatchObject({ status: 503, code: 'SERVER_WAKING' });
    expect(error.isWaking).toBe(true);
    expect(error.isNetwork).toBe(false);
    expect(holdsWholeQueue(error)).toBe('outage');
  });

  it('retries a read that timed out against a cold server, once it is up', async () => {
    let sent = 0;
    const calls = fakeRender((c) => {
      if (c.url === '/health') return health;
      return ++sent === 1 ? { timeout: true } : ok('late');
    });
    await expect(api.get('/users/profile')).resolves.toBe('late');
    expect(calls.map((c) => c.url)).toEqual(['/users/profile', '/health', '/users/profile']);
  });

  it('never resends a write that timed out (it may have landed; the outbox decides)', async () => {
    const calls = fakeRender((c) => (c.url === '/health' ? health : { timeout: true }));
    const error = await api.post('/auth/register', {}, PUBLIC).catch((e) => e);
    expect(error).toMatchObject({ code: 'TIMEOUT' });
    expect(calls.map((c) => c.url)).toEqual(['/auth/register']);
  });
});

describe('warmUp', () => {
  it('pings /health once while the server may be asleep, and not again once it answered', async () => {
    const calls = fakeRender(() => health);
    warmUp();
    warmUp();
    await new Promise((r) => setTimeout(r, 0));
    expect(calls.map((c) => c.url)).toEqual(['/health']);
    expect(calls[0]?.timeout).toBe(WAKE_TIMEOUT_MS);
    warmUp();
    await new Promise((r) => setTimeout(r, 0));
    expect(calls).toHaveLength(1);
  });

  it('never shows "waking" for its own ping', async () => {
    jest.useFakeTimers();
    fakeRender(() => new Promise(() => undefined));
    warmUp();
    await jest.advanceTimersByTimeAsync(SLOW_AFTER_MS * 2);
    expect(useServerWake.getState().waking).toBe(false);
  });
});
