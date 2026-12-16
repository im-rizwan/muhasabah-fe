import axios, { type AxiosInstance, type AxiosRequestConfig, type InternalAxiosRequestConfig } from 'axios';
import { Config } from '@/constants/config';
import { lastActiveStore, tokenStore } from '@/services/tokens';
import { buildUserAgent } from '@/services/user-agent';
import { ApiError, toApiError } from './errors';
import type { ApiPath, AuthTokens, Envelope } from './types';

declare module 'axios' {
  interface AxiosRequestConfig {
    /** Public endpoint: send no token and never try to refresh on a 401. */
    skipAuth?: boolean;
    /** Set on the one retry after a refresh, so a request is retried once at most. */
    _retried?: boolean;
  }
}

/**
 * Most calls answer in well under a second; the first call after the server
 * has been idle can take up to a minute while it wakes (flows.md, Step 0), so
 * the launch check passes a longer timeout.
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
    refreshing = (async () => {
      const tokens = tokenStore.get();
      if (!tokens) throw new ApiError(401, 'SESSION_EXPIRED', 'No session');
      const stillCurrent = () => tokenStore.get()?.refreshToken === tokens.refreshToken;
      let fresh: AuthTokens;
      try {
        const res = await refreshHttp.post<Envelope<AuthTokens>>('/auth/refresh', { refreshToken: tokens.refreshToken });
        fresh = res.data.data;
      } catch (error) {
        const apiError = toApiError(error);
        if (apiError.status === 401) {
          if (stillCurrent()) await tokenStore.clear();
          throw new ApiError(401, 'SESSION_EXPIRED', apiError.message);
        }
        throw apiError;
      }
      if (!stillCurrent()) throw new ApiError(401, 'SESSION_EXPIRED', 'The session ended during the refresh');
      await tokenStore.set(fresh);
      return fresh;
    })().finally(() => {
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

http.interceptors.request.use((config) => {
  if (config.skipAuth) return config;
  return authorize(config, tokenStore.get()?.accessToken);
});

http.interceptors.response.use(
  (response) => {
    if (!response.config.skipAuth) noteActive();
    return response;
  },
  async (error) => {
    const config = (error?.config ?? {}) as InternalAxiosRequestConfig;
    const status: number | undefined = error?.response?.status;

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

async function call<T>(config: AxiosRequestConfig & { url: Path }): Promise<T> {
  try {
    const res = await http.request<Envelope<T>>(config);
    return res.data.data;
  } catch (error) {
    throw toApiError(error);
  }
}

export const api = {
  get: <T>(url: Path, config?: AxiosRequestConfig) => call<T>({ ...config, method: 'GET', url }),
  post: <T>(url: Path, data?: unknown, config?: AxiosRequestConfig) => call<T>({ ...config, method: 'POST', url, data }),
  put: <T>(url: Path, data?: unknown, config?: AxiosRequestConfig) => call<T>({ ...config, method: 'PUT', url, data }),
  delete: <T>(url: Path, config?: AxiosRequestConfig) => call<T>({ ...config, method: 'DELETE', url }),
};

/** For calls that need no session: register, sign-in, codes, resets. */
export const PUBLIC: AxiosRequestConfig = { skipAuth: true };

/** Tests only: route both instances through a fake adapter. */
export function __setAdapterForTests(adapter: AxiosRequestConfig['adapter']): void {
  http.defaults.adapter = adapter;
  refreshHttp.defaults.adapter = adapter;
}
