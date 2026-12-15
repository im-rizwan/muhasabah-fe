import { AxiosError, AxiosHeaders, type AxiosAdapter, type InternalAxiosRequestConfig } from 'axios';
import { __setAdapterForTests, api, PUBLIC, setSessionExpiredHandler } from '../client';
import { ApiError } from '../errors';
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

it('gives errors without a code the server default, OPERATIONAL_ERROR', async () => {
  fakeServer(() => ({ status: 422, data: { success: false, error: { message: 'Invalid or expired OTP' } } }));
  await expect(api.post('/auth/verify-email', { email: 'a@b.co', otp: '000000' }, PUBLIC)).rejects.toMatchObject({
    status: 422,
    code: 'OPERATIONAL_ERROR',
    isUnprocessable: true,
  });
});

it('only accepts paths that exist in the API contract', () => {
  // Compile-time check: tsc fails if these stop being errors
  // @ts-expect-error not an endpoint
  void (() => api.get('/auth/whoami'));
  void (() => api.delete('/auth/sessions/abc'));
});
