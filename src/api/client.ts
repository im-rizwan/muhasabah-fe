import axios, { AxiosError, type AxiosInstance, type AxiosRequestConfig, type AxiosResponse, type InternalAxiosRequestConfig } from 'axios';
import { Config } from '@/constants/config';
import { lastActiveStore, tokenStore } from '@/services/tokens';
import { buildUserAgent } from '@/services/user-agent';
import { fillRoute } from './contract';
import type { OptionsArg, WriteRequest } from './endpoint';
import { ApiError, toApiError } from './errors';
import { responseContract, type AppRoute, type Data } from './responses';
import type { ApiPath, AuthTokens, Envelope } from './types';
import { storedTokens, withRefreshLock } from './refresh-lock';
import { checkResponse } from './validation';
import { answeredHere, askedOf, delivered } from '@/ledger/server/adapter';
import type { Answered, Asked } from '@/ledger/server';
import { untilSeen } from './quiet';
import { isServerCold, noteServerAnswered, shouldWaitForWake, waitForWake, watchRequest, type PingResult } from './wake';

declare module 'axios' {
  interface AxiosRequestConfig {
    /** Public endpoint: send no token and never try to refresh on a 401. */
    skipAuth?: boolean;
    /** Set on the one retry after a refresh, so a request is retried once at most. */
    _retried?: boolean;
    /** A /health ping while the server wakes: never waited on or retried itself. */
    _wakePing?: boolean;
    /** Set on the one resend after the server woke. */
    _wakeRetried?: boolean;
    /** Ends this request's "Waking things up" watch (wake.ts). */
    _wakeWatch?: () => void;
  }
}

/**
 * Most calls answer in well under a second; the first call after the server
 * has been idle can take up to a minute while it wakes (flows.md, Step 0), so
 * every call to a server that may be asleep gets the longer timeout (wake.ts).
 */
export const DEFAULT_TIMEOUT_MS = 30_000;
export const WAKE_TIMEOUT_MS = 75_000;

const userAgent = buildUserAgent();
const baseHeaders: Record<string, string> = { Accept: 'application/json', 'Content-Type': 'application/json' };
if (userAgent) baseHeaders['User-Agent'] = userAgent;

function createInstance(): AxiosInstance {
  return axios.create({ baseURL: Config.apiUrl, timeout: DEFAULT_TIMEOUT_MS, headers: baseHeaders });
}

/** Used by every call. */
export const http = createInstance();
/** Used only for /auth/refresh, so a refresh never passes through the 401 handling below. */
const refreshHttp = createInstance();

// Development and tests: every answer from our API is checked against the
// response contract (validation.ts); release builds skip it.
refreshHttp.interceptors.response.use(
  (response) => {
    // As below: an answer without a status is a page that is being left, and there are no tokens in it to keep
    if (!response.status) throw new AxiosError('Network Error', AxiosError.ERR_NETWORK, response.config, response.request);
    checkResponse(response.config.method, response.config.url, response.status, response.data);
    return response;
  },
  (error) => {
    const response = (error as AxiosError | undefined)?.response;
    if (response && !isWakeAnswer(response)) checkResponse(response.config.method, response.config.url, response.status, response.data);
    throw error;
  }
);

// ---------------------------------------------------------------------------
// What this device answers itself
// ---------------------------------------------------------------------------

/**
 * Everything a person logs is kept on their device and answered from there
 * (ledger/keep.ts). The server only ever gets locked boxes (api/vault.ts), so
 * no request on one of those paths may reach it: `http` refuses to send one.
 */
let keeper: ((asked: Asked) => Promise<Answered>) | null = null;
/** Off only for tests and the test copy, whose own adapter answers everything. */
let hereOnly = true;
export function setKeeper(ask: typeof keeper): void {
  keeper = ask;
}
/** Whether records are answered from this device: always, in a real build. */
export const answersHere = (): boolean => hereOnly;

const local = axios.create({
  headers: baseHeaders,
  adapter: async (config) => {
    if (!keeper) throw new Error('Nothing is open on this device');
    return delivered(config, await keeper(askedOf(config)));
  },
});
local.interceptors.response.use((response) => {
  checkResponse(response.config.method, response.config.url, response.status, response.data);
  return response;
});
/** Without the server's address and version, however the address was written. */
const pathOf = (config: AxiosRequestConfig) => String(config.url ?? '').split('?')[0]!.replace(/^https?:\/\/[^/]+(\/.*?\/v\d+(?=\/)|\/v\d+(?=\/))?/, '');
/** Any request of the app: answered here, or sent on. */
export const dispatch = <T>(config: AxiosRequestConfig): Promise<AxiosResponse<T>> => (hereOnly && answeredHere(pathOf(config)) ? local : http).request<T>(config);

/**
 * All that may leave: signing in, the email address, whether the server and
 * its database are awake, and the locked copy. Named here one by one, so that
 * anything new, or an address written in a way nobody thought of, stays on
 * the device.
 */
const SERVER = new URL(Config.apiUrl);
const V1 = SERVER.pathname.replace(/\/$/, '');
const EXACT = [`${V1}/health`, `${V1}/health/db`];
const LEAVES = [`${V1}/auth/`, `${V1}/users/email/`, `${V1.replace(/\/v1$/, '')}/v2/`];
const mayLeave = (config: AxiosRequestConfig): boolean => {
  try {
    // As axios puts it together, and read the way a server would
    const { origin, pathname, search } = new URL(http.getUri(config));
    return origin === SERVER.origin && !search && !/%|\/\/|\\/.test(pathname) && (EXACT.includes(pathname) || LEAVES.some((start) => pathname.startsWith(start)));
  } catch {
    return false;
  }
};
http.interceptors.request.use((config) => {
  if (hereOnly && !mayLeave(config)) throw new ApiError(500, 'NEVER_LEAVES', 'This is kept on the device');
  return config;
});

// ---------------------------------------------------------------------------
// Session expiry hand-off
// ---------------------------------------------------------------------------

/**
 * Called when a refresh is refused. The auth store shows "Please sign in
 * again" (screen 55) over the current screen and resolves once the person
 * has signed in (new tokens stored), so the failed request is retried and
 * nothing they typed is lost. It rejects if they leave instead.
 */
type SessionExpiredHandler = () => Promise<void>;
let onSessionExpired: SessionExpiredHandler | null = null;
let waitingForSignIn: Promise<void> | null = null;

export function setSessionExpiredHandler(handler: SessionExpiredHandler | null): void {
  onSessionExpired = handler;
}

function waitForSignIn(): Promise<void> {
  if (!onSessionExpired) return Promise.reject(new ApiError(401, 'SESSION_EXPIRED', 'Session expired'));
  if (!waitingForSignIn) {
    waitingForSignIn = onSessionExpired().finally(() => {
      waitingForSignIn = null;
    });
  }
  return waitingForSignIn;
}

// ---------------------------------------------------------------------------
// Refresh, once at a time
// ---------------------------------------------------------------------------

let refreshing: Promise<AuthTokens> | null = null;

/**
 * Swaps the refresh token for a new pair. Single-flight: the server rotates
 * the refresh token on every use and refuses one a concurrent request already
 * rotated, so parallel 401s must share one refresh.
 *
 * Rejects with SESSION_EXPIRED when the server refuses the token (expired
 * after 7 days, or signed out elsewhere), or with a network error, in which
 * case the session is kept and nothing is signed out.
 *
 * The answer only counts for the session it was asked for: if the stored
 * refresh token changed meanwhile (signed out, or signed in again), the new
 * pair is not stored, nothing is cleared, and it rejects with SESSION_EXPIRED.
 * So a slow refresh can never write an ended session's tokens back.
 */
export function refreshTokens(): Promise<AuthTokens> {
  if (!refreshing) {
    const asked = tokenStore.get();
    refreshing = withRefreshLock(async () => {
      const tokens = tokenStore.get();
      if (!tokens) throw new ApiError(401, 'SESSION_EXPIRED', 'No session');
      // Web: another tab's new pair arrived (session-sync) while this one waited for the lock
      if (asked && tokens.refreshToken !== asked.refreshToken) return tokens;
      // Web: another tab may have refreshed while this one waited for the lock
      const shared = storedTokens();
      if (shared && shared.refreshToken !== tokens.refreshToken) {
        tokenStore.adopt(shared);
        return shared;
      }
      // On the web the pair saved by any tab counts too, so a refusal never clears a newer pair
      const stillCurrent = () => {
        if (tokenStore.get()?.refreshToken !== tokens.refreshToken) return false;
        const saved = storedTokens();
        return !saved || saved.refreshToken === tokens.refreshToken;
      };
      let fresh: AuthTokens;
      try {
        const res = await refreshHttp.post<Envelope<AuthTokens>>('/auth/refresh', { refreshToken: tokens.refreshToken });
        fresh = res.data.data;
      } catch (error) {
        const apiError = toApiError(error);
        if (apiError.status === 401) {
          // Web without the lock: another tab spent this token first and saved the new pair
          const saved = storedTokens();
          if (saved && saved.refreshToken !== tokens.refreshToken && tokenStore.get()?.refreshToken === tokens.refreshToken) {
            tokenStore.adopt(saved);
            return saved;
          }
          if (stillCurrent()) await tokenStore.clear();
          throw new ApiError(401, 'SESSION_EXPIRED', apiError.message);
        }
        throw apiError;
      }
      if (!stillCurrent()) throw new ApiError(401, 'SESSION_EXPIRED', 'The session ended during the refresh');
      await tokenStore.set(fresh);
      return fresh;
    }).finally(() => {
      refreshing = null;
    });
  }
  return refreshing;
}

/**
 * Resolves once no refresh is running, whatever its outcome (sign-out waits
 * for it before logging out). With `timeoutMs`, gives up after that long and
 * resolves false; a refresh that answers later still stores nothing once its
 * session has been cleared (see refreshTokens).
 */
export async function refreshSettled(timeoutMs?: number): Promise<boolean> {
  const settled = (async () => {
    while (refreshing) await refreshing.catch(() => undefined);
    return true;
  })();
  if (timeoutMs === undefined) return settled;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timedOut = new Promise<boolean>((resolve) => {
    timer = setTimeout(() => resolve(false), timeoutMs);
  });
  try {
    return await Promise.race([settled, timedOut]);
  } finally {
    clearTimeout(timer);
  }
}

// ---------------------------------------------------------------------------
// Interceptors
// ---------------------------------------------------------------------------

const ACTIVE_WRITE_INTERVAL_MS = 60 * 60 * 1000;
let lastActiveWrite = 0;

function noteActive(): void {
  const now = Date.now();
  if (now - lastActiveWrite < ACTIVE_WRITE_INTERVAL_MS) return;
  lastActiveWrite = now;
  lastActiveStore.set(now).catch(() => undefined);
}

function authorize(config: InternalAxiosRequestConfig, accessToken: string | undefined): InternalAxiosRequestConfig {
  if (accessToken) config.headers.set('Authorization', `Bearer ${accessToken}`);
  else config.headers.delete('Authorization');
  return config;
}

// ---------------------------------------------------------------------------
// A sleeping server (wake.ts)
// ---------------------------------------------------------------------------

/** Render's own pages and proxy errors are HTML; our API always answers JSON. */
function isHtml(response: AxiosResponse | undefined): boolean {
  const type = response?.headers?.['content-type'];
  return typeof type === 'string' && type.includes('text/html');
}

/**
 * An answer from Render's proxy while the server starts, not from our API:
 * a 502/503/504 without our error envelope, or an HTML page. Our API's own
 * 503 (a prayer-times provider down) carries `{ error: { code } }` and is a
 * real answer.
 */
export function isWakeAnswer(response: AxiosResponse | undefined): boolean {
  if (!response) return false;
  if (isHtml(response)) return true;
  if (response.status !== 502 && response.status !== 503 && response.status !== 504) return false;
  const data = response.data as { error?: unknown } | null | undefined;
  return !(data && typeof data === 'object' && data.error && typeof data.error === 'object');
}

/** One GET /health (never rate limited), for waitForWake and warmUp. */
async function pingHealth(timeoutMs: number): Promise<PingResult> {
  try {
    const res = await http.get('/health', { skipAuth: true, timeout: timeoutMs, _wakePing: true });
    return isWakeAnswer(res) ? 'waking' : 'awake';
  } catch (error) {
    const apiError = toApiError(error);
    if (apiError.code === 'NETWORK_ERROR') return 'unreachable';
    // Timed out, or the proxy is still answering for it
    if (apiError.status === 0 || apiError.status >= 500) return 'waking';
    return 'awake';
  }
}

let warming: Promise<PingResult> | null = null;

/**
 * Starts waking the server early, without waiting for it: at launch and when
 * the app comes to the foreground, so it is up by the time the person signs
 * in or a screen loads. Does nothing while the server is known to be awake.
 */
export function warmUp(): void {
  if (warming || !isServerCold()) return;
  warming = pingHealth(WAKE_TIMEOUT_MS).finally(() => {
    warming = null;
  });
}

http.interceptors.request.use((config) => {
  if (!config._wakePing) {
    // A server that may be asleep needs up to a minute for its first answer
    if (config.timeout === DEFAULT_TIMEOUT_MS && isServerCold()) config.timeout = WAKE_TIMEOUT_MS;
    config._wakeWatch?.();
    config._wakeWatch = watchRequest();
  }
  if (config.skipAuth) return config;
  return authorize(config, tokenStore.get()?.accessToken);
});

// Last here, so it is asked first (axios goes through them backwards)
for (const instance of [http, refreshHttp]) instance.interceptors.request.use(async (config) => (await untilSeen(), config));

/** Whether this request, which met a server still starting, should wait for it and be sent once more. */
function mayWaitOut(config: InternalAxiosRequestConfig): boolean {
  return !config._wakePing && !config._wakeRetried && shouldWaitForWake();
}

/**
 * A wake answer that is safe to send again. Reads and writes with an
 * Idempotency-Key always are. Other writes (sign-in, password, register) only
 * after a 503 or Render's page, which mean the server never got the request;
 * a 502 or 504 can come after the server already handled it.
 */
function safeToResend(config: InternalAxiosRequestConfig, response: AxiosResponse | undefined): boolean {
  const method = (config.method ?? 'get').toLowerCase();
  if (method === 'get' || method === 'head') return true;
  if (config.headers?.get?.('Idempotency-Key')) return true;
  return !!response && (response.status === 503 || isHtml(response));
}

/** The error for a request that met the proxy while the server starts and couldn't wait it out. */
function wakingError(error: ApiError): ApiError {
  // Only while the server may be asleep: a 503 from a server that answered a minute ago is an outage
  if (!isServerCold()) return error;
  return new ApiError(error.status, 'SERVER_WAKING', 'The server is still starting', error.retryAfterSeconds, error.details);
}

/**
 * A read that timed out against a server that may be asleep: it was probably
 * held while the server started. Reads only: a write that timed out may have
 * landed, and the outbox (Idempotency-Key) or the person decides whether to
 * send it again.
 */
function isColdReadTimeout(config: InternalAxiosRequestConfig, apiError: ApiError): boolean {
  const method = (config.method ?? 'get').toLowerCase();
  return apiError.code === 'TIMEOUT' && (method === 'get' || method === 'head');
}

http.interceptors.response.use(
  async (response) => {
    response.config._wakeWatch?.();
    // Firefox ends the requests of a page that is reloaded or closed without an error, and axios takes that for an
    // answer. The page still runs for a moment then, and would write down that the server has what it never got
    if (!response.status) throw toApiError(new AxiosError('Network Error', AxiosError.ERR_NETWORK, response.config, response.request));
    if (isWakeAnswer(response)) {
      // An HTML page with a 200: Render's own, not our API. Waited out like a 503.
      const config = response.config;
      if (mayWaitOut(config) && safeToResend(config, response) && (await waitForWake(pingHealth))) {
        config._wakeRetried = true;
        return http.request(config);
      }
      if (!config._wakePing) throw wakingError(new ApiError(503, 'SERVER_WAKING', 'The server is still starting'));
      return response;
    }
    noteServerAnswered();
    if (!response.config.skipAuth) noteActive();
    // A /health ping while the server wakes only asks whether it is up: its answer is never the contract's to judge
    if (!response.config._wakePing) checkResponse(response.config.method, response.config.url, response.status, response.data);
    return response;
  },
  async (error) => {
    const config = (error?.config ?? {}) as InternalAxiosRequestConfig;
    const response = (error as AxiosError | undefined)?.response;
    const status: number | undefined = response?.status;
    config._wakeWatch?.();

    if (isWakeAnswer(response)) {
      // Render's proxy while the server starts: wait until it is up, then send this once more
      if (mayWaitOut(config) && safeToResend(config, response) && (await waitForWake(pingHealth))) {
        config._wakeRetried = true;
        return http.request(config);
      }
      throw config._wakePing ? toApiError(error) : wakingError(toApiError(error));
    }
    if (response) {
      noteServerAnswered();
      if (!config._wakePing) checkResponse(config.method, config.url, response.status, response.data);
    } else if (config.url && mayWaitOut(config) && isColdReadTimeout(config, toApiError(error)) && (await waitForWake(pingHealth))) {
      config._wakeRetried = true;
      return http.request(config);
    }

    if (status !== 401 || config.skipAuth || config._retried) throw toApiError(error);

    config._retried = true;
    const sentWith = String(config.headers.get('Authorization') ?? '').replace(/^Bearer /, '');
    const latest = tokenStore.get()?.accessToken;

    // Another request already refreshed while this one was in flight: just retry
    if (latest && latest !== sentWith) return http.request(authorize(config, latest));

    const session = tokenStore.get()?.refreshToken;
    try {
      const tokens = await refreshTokens();
      return http.request(authorize(config, tokens.accessToken));
    } catch (refreshError) {
      const apiError = toApiError(refreshError);
      if (apiError.code !== 'SESSION_EXPIRED') throw apiError;
      // Someone else's session started meanwhile: this request's session is over, never replay it under theirs
      const now = tokenStore.get()?.refreshToken;
      if (now && now !== session) throw apiError;
      // Hold the request until the person signs in again over this screen, then retry it
      await waitForSignIn();
      return http.request(authorize(config, tokenStore.get()?.accessToken));
    }
  }
);

// ---------------------------------------------------------------------------
// Typed helpers: unwrap { success, data } and type the path against the contract
// ---------------------------------------------------------------------------

/** `/auth/sessions/{id}` in the contract accepts `/auth/sessions/<anything>`. */
type Filled<P> = P extends `${infer Base}/{${string}}` ? `${Base}/${string}` : never;
type Path = ApiPath | Filled<ApiPath>;

function call<T>(config: AxiosRequestConfig & { url: Path }): Promise<T> {
  return send(config, (res: AxiosResponse<Envelope<T> | null>) => res.data?.data as T);
}

export const api = {
  get: <T>(url: Path, config?: AxiosRequestConfig) => call<T>({ ...config, method: 'GET', url }),
  post: <T>(url: Path, data?: unknown, config?: AxiosRequestConfig) => call<T>({ ...config, method: 'POST', url, data }),
  put: <T>(url: Path, data?: unknown, config?: AxiosRequestConfig) => call<T>({ ...config, method: 'PUT', url, data }),
  delete: <T>(url: Path, config?: AxiosRequestConfig) => call<T>({ ...config, method: 'DELETE', url }),
  /** Sends a write built by `write()` straight away (not through the outbox), e.g. an unarchive before a log is sent again. */
  send: (req: WriteRequest) => call<unknown>({ method: req.method, url: req.path as Path, ...(req.body !== undefined ? { data: req.body } : {}) }),
};

/**
 * Calls one route of the contract, typed end to end: the path parameters,
 * query and body from the spec, the answer from the response contract
 * (`responses.ts`), which the client also checks at run time in development
 * and tests. `request('GET /customization/skills/{skillId}/topics', { path: { skillId } })`.
 */
export function request<R extends AppRoute>(route: R, ...[options]: OptionsArg<R, { config?: AxiosRequestConfig }>): Promise<Data<R>> {
  const { path, query, body, config } = (options ?? {}) as { path?: Record<string, string>; query?: Record<string, unknown>; body?: unknown; config?: AxiosRequestConfig };
  const kind = responseContract(route)?.kind;
  return send<Data<R>>(
    {
      ...config,
      method: route.slice(0, route.indexOf(' ')),
      url: fillRoute(route, path) as Path,
      ...(query !== undefined ? { params: query } : {}),
      ...(body !== undefined ? { data: body } : {}),
    },
    // A 204 has no body, and a raw route (/health) has no envelope to unwrap
    (res) => (kind === 'empty' ? undefined : kind === 'raw' ? res.data : res.data?.data) as Data<R>
  );
}

async function send<T>(config: AxiosRequestConfig & { url: Path }, read: (res: AxiosResponse) => T): Promise<T> {
  try {
    return read(await dispatch(config));
  } catch (error) {
    throw toApiError(error);
  }
}

/** For calls that need no session: register, sign-in, codes, resets. */
export const PUBLIC: AxiosRequestConfig = { skipAuth: true };

/** Tests only: `http` is a stand-in for the old server, which answered everything. */
export function __serverAnswersForTests(): void {
  hereOnly = false;
}

/** Tests only: route both instances through a fake adapter. */
export function __setAdapterForTests(adapter: AxiosRequestConfig['adapter']): void {
  hereOnly = false;
  http.defaults.adapter = adapter;
  refreshHttp.defaults.adapter = adapter;
}
