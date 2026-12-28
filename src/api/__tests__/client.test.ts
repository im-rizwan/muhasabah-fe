import { AxiosError, AxiosHeaders, type AxiosAdapter, type InternalAxiosRequestConfig } from 'axios';
import { __setAdapterForTests, api, PUBLIC, refreshTokens, setSessionExpiredHandler } from '../client';
import { ApiError } from '../errors';
import { __setValidationModeForTests } from '../validation';
import { tokenStore } from '@/services/tokens';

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
jest.mock('@/services/user-agent', () => ({ buildUserAgent: () => 'Muhasabah/1.0 (iPhone; iOS 18)' }));

// The client's own mechanics, with stand-in answers: the response contract
// is tested in validation.test.ts and against the real API in e2e/.
beforeAll(() => __setValidationModeForTests('off'));
afterAll(() => __setValidationModeForTests('default'));

type Reply = { status: number; data?: unknown; headers?: Record<string, string> };
type Route = (config: InternalAxiosRequestConfig) => Reply | Promise<Reply>;

/** A fake server: records each request and answers from `route`. */
function fakeServer(route: Route) {
  const calls: { url: string; auth: string | undefined; body: unknown; ua: unknown }[] = [];
  const adapter: AxiosAdapter = async (config) => {
    const headers = AxiosHeaders.from(config.headers);
    calls.push({
      url: config.url ?? '',
      auth: headers.get('Authorization') as string | undefined,
      body: config.data ? JSON.parse(config.data as string) : undefined,
      ua: headers.get('User-Agent'),
    });
    const reply = await route(config);
    const response = { status: reply.status, statusText: '', data: reply.data, headers: reply.headers ?? {}, config };
    if (reply.status >= 400) throw new AxiosError('fail', undefined, config, undefined, response);
    return response;
  };
  __setAdapterForTests(adapter);
  return calls;
}

const ok = (data: unknown): Reply => ({ status: 200, data: { success: true, data } });
const fail = (status: number, code?: string, headers?: Record<string, string>): Reply => ({
  status,
  data: { success: false, error: { code, message: 'nope' } },
  headers,
});

beforeEach(async () => {
  await tokenStore.set({ accessToken: 'access-1', refreshToken: 'refresh-1' });
  setSessionExpiredHandler(null);
});

it('an answer without a status, as Firefox gives for a page that goes away, is no answer', async () => {
  fakeServer(() => ({ status: 0, data: '' }));
  await expect(api.post('/tracking/quran', {})).rejects.toMatchObject({ code: 'NETWORK_ERROR' });
});

it('unwraps the envelope, sends the bearer token and the app User-Agent', async () => {
  const calls = fakeServer(() => ok({ isOnboarded: true }));
  await expect(api.get('/users/onboarding/status')).resolves.toEqual({ isOnboarded: true });
  expect(calls[0]).toMatchObject({ url: '/users/onboarding/status', auth: 'Bearer access-1', ua: 'Muhasabah/1.0 (iPhone; iOS 18)' });
});

it('sends no token on public calls and never refreshes their 401s', async () => {
  const calls = fakeServer(() => fail(401, 'INVALID_CREDENTIALS'));
  const error = await api.post('/auth/login', { email: 'a@b.co', password: 'x' }, PUBLIC).catch((e) => e);
  expect(error).toBeInstanceOf(ApiError);
  expect(error).toMatchObject({ status: 401, code: 'INVALID_CREDENTIALS' });
  expect(calls).toHaveLength(1);
  expect(calls[0]?.auth).toBeUndefined();
});

it('on a 401, refreshes once with the stored refresh token, stores the rotated pair and retries', async () => {
  const calls = fakeServer((c) => {
    if (c.url === '/auth/refresh') return ok({ accessToken: 'access-2', refreshToken: 'refresh-2' });
    const auth = AxiosHeaders.from(c.headers).get('Authorization');
    return auth === 'Bearer access-2' ? ok({ id: 'u1' }) : fail(401);
  });
  await expect(api.get('/auth/session')).resolves.toEqual({ id: 'u1' });
  expect(calls.map((c) => c.url)).toEqual(['/auth/session', '/auth/refresh', '/auth/session']);
  expect(calls[1]?.body).toEqual({ refreshToken: 'refresh-1' });
  expect(tokenStore.get()).toEqual({ accessToken: 'access-2', refreshToken: 'refresh-2' });
});

it('shares one refresh between parallel 401s (the server refuses a reused refresh token)', async () => {
  let refreshes = 0;
  fakeServer(async (c) => {
    if (c.url === '/auth/refresh') {
      refreshes += 1;
      await new Promise((r) => setTimeout(r, 10));
      return ok({ accessToken: 'access-2', refreshToken: 'refresh-2' });
    }
    return AxiosHeaders.from(c.headers).get('Authorization') === 'Bearer access-2' ? ok(c.url) : fail(401);
  });
  const results = await Promise.all([api.get('/auth/session'), api.get('/auth/sessions'), api.get('/users/profile')]);
  expect(results).toEqual(['/auth/session', '/auth/sessions', '/users/profile']);
  expect(refreshes).toBe(1);
});

it('when refresh is refused, waits for the sign-in sheet and then retries the same request', async () => {
  let signedInAgain = false;
  const calls = fakeServer((c) => {
    if (c.url === '/auth/refresh') return fail(401);
    if (c.url === '/users/profile' && c.method === 'put') {
      return signedInAgain ? ok({ saved: JSON.parse(c.data as string) }) : fail(401, 'SESSION_REVOKED');
    }
    return fail(404);
  });
  setSessionExpiredHandler(async () => {
    expect(tokenStore.get()).toBeNull(); // the refused session was cleared
    signedInAgain = true;
    await tokenStore.set({ accessToken: 'access-9', refreshToken: 'refresh-9' });
  });
  await expect(api.put('/users/profile', { city: 'Pune' })).resolves.toEqual({ saved: { city: 'Pune' } });
  expect(calls.at(-1)).toMatchObject({ url: '/users/profile', auth: 'Bearer access-9', body: { city: 'Pune' } });
});

it('fails with SESSION_EXPIRED when there is no one to sign in again', async () => {
  fakeServer((c) => (c.url === '/auth/refresh' ? fail(401) : fail(401)));
  await expect(api.get('/auth/session')).rejects.toMatchObject({ code: 'SESSION_EXPIRED' });
});

it('keeps the session when refresh fails for network reasons', async () => {
  const adapter: AxiosAdapter = async (config) => {
    if (config.url === '/auth/refresh') throw new AxiosError('Network Error', 'ERR_NETWORK', config);
    throw new AxiosError('fail', undefined, config, undefined, { status: 401, statusText: '', data: {}, headers: {}, config });
  };
  __setAdapterForTests(adapter);
  await expect(api.get('/auth/session')).rejects.toMatchObject({ code: 'NETWORK_ERROR' });
  expect(tokenStore.get()).toEqual({ accessToken: 'access-1', refreshToken: 'refresh-1' });
});

it('reads the wait from RateLimit-Reset on a 429', async () => {
  fakeServer(() => fail(429, 'RATE_LIMITED', { 'ratelimit-reset': '690' }));
  const error = (await api.post('/auth/resend-verification', { email: 'a@b.co' }, PUBLIC).catch((e) => e)) as ApiError;
  expect(error).toMatchObject({ status: 429, code: 'RATE_LIMITED', retryAfterSeconds: 690 });
  expect(error.retryAfterMinutes).toBe(12);
});

it('reads Retry-After on a 503, but never a 5xx’s RateLimit-Reset (sent on every answer)', async () => {
  fakeServer(() => fail(503, 'OPERATIONAL_ERROR', { 'retry-after': '30' }));
  expect(await api.get('/health').catch((e) => e)).toMatchObject({ status: 503, retryAfterSeconds: 30 });

  fakeServer(() => fail(500, 'INTERNAL_SERVER_ERROR', { 'ratelimit-reset': '600' }));
  expect(await api.get('/health').catch((e) => e)).toMatchObject({ status: 500, retryAfterSeconds: null });

  const at = new Date(Date.now() + 90_000).toUTCString();
  fakeServer(() => fail(503, 'OPERATIONAL_ERROR', { 'retry-after': at }));
  const error = (await api.get('/health').catch((e) => e)) as ApiError;
  expect(error.retryAfterSeconds).toBeGreaterThanOrEqual(88);
  expect(error.retryAfterSeconds).toBeLessThanOrEqual(90);
});

it('gives errors without a code the server default, OPERATIONAL_ERROR', async () => {
  fakeServer(() => ({ status: 422, data: { success: false, error: { message: 'Invalid or expired OTP' } } }));
  await expect(api.post('/auth/verify-email', { email: 'a@b.co', otp: '000000' }, PUBLIC)).rejects.toMatchObject({
    status: 422,
    code: 'OPERATIONAL_ERROR',
    isUnprocessable: true,
  });
});

it('keeps the error’s details (ITEM_IN_USE, ITEM_ARCHIVED, a taken name)', async () => {
  fakeServer(() => ({ status: 409, data: { success: false, error: { code: 'ITEM_IN_USE', message: 'In use', details: { usageCount: 3, canArchive: true } } } }));
  expect(await api.delete('/customization/skills/{id}' as never).catch((e) => e)).toMatchObject({ status: 409, code: 'ITEM_IN_USE', details: { usageCount: 3, canArchive: true } });
  fakeServer(() => ({ status: 422, data: { success: false, error: { code: 'VALIDATION_ERROR', message: 'Bad', details: [{ field: 'name' }] } } }));
  expect(await api.get('/health').catch((e) => e)).toMatchObject({ status: 422, details: null });
});

it('only accepts paths that exist in the API contract', () => {
  // Compile-time check: tsc fails if these stop being errors
  // @ts-expect-error not an endpoint
  void (() => api.get('/auth/whoami'));
  void (() => api.delete('/auth/sessions/abc'));
});

// R5
describe('a refresh answer only counts for the session it was asked for', () => {
  /** /auth/refresh waits until `answer` is called. */
  function heldRefresh(reply: Reply) {
    let release: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const calls = fakeServer(async (c) => {
      if (c.url !== '/auth/refresh') return fail(401);
      await gate;
      return reply;
    });
    return { calls, answer: release };
  }
  const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

  it('does not write the rotated pair back when the tokens were cleared meanwhile (signed out)', async () => {
    const refresh = heldRefresh(ok({ accessToken: 'access-2', refreshToken: 'refresh-2' }));
    const pending = refreshTokens();
    await tick();
    await tokenStore.clear();
    refresh.answer();
    await expect(pending).rejects.toMatchObject({ status: 401, code: 'SESSION_EXPIRED' });
    expect(tokenStore.get()).toBeNull();
  });

  it('neither overwrites nor clears a session that started meanwhile', async () => {
    const rotated = heldRefresh(ok({ accessToken: 'access-2', refreshToken: 'refresh-2' }));
    const first = refreshTokens();
    await tick();
    await tokenStore.set({ accessToken: 'access-9', refreshToken: 'refresh-9' });
    rotated.answer();
    await expect(first).rejects.toMatchObject({ code: 'SESSION_EXPIRED' });
    expect(tokenStore.get()).toEqual({ accessToken: 'access-9', refreshToken: 'refresh-9' });

    await tokenStore.set({ accessToken: 'access-1', refreshToken: 'refresh-1' });
    const refused = heldRefresh(fail(401));
    const second = refreshTokens();
    await tick();
    await tokenStore.set({ accessToken: 'access-9', refreshToken: 'refresh-9' });
    refused.answer();
    await expect(second).rejects.toMatchObject({ code: 'SESSION_EXPIRED' });
    expect(tokenStore.get()).toEqual({ accessToken: 'access-9', refreshToken: 'refresh-9' });
  });

  it('does not open "sign in again" for, or replay under, a session that started meanwhile', async () => {
    const handler = jest.fn(async () => undefined);
    setSessionExpiredHandler(handler);
    const refresh = heldRefresh(ok({ accessToken: 'access-2', refreshToken: 'refresh-2' }));
    const request = api.get('/auth/session');
    await tick();
    await tokenStore.set({ accessToken: 'access-9', refreshToken: 'refresh-9' });
    refresh.answer();
    await expect(request).rejects.toMatchObject({ code: 'SESSION_EXPIRED' });
    expect(handler).not.toHaveBeenCalled();
    expect(refresh.calls.filter((c) => c.auth === 'Bearer access-9')).toEqual([]);
  });
});
