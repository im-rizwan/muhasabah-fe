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
 */
export function refreshTokens(): Promise<AuthTokens> {
  if (!refreshing) {
    refreshing = (async () => {
      const tokens = tokenStore.get();
      if (!tokens) throw new ApiError(401, 'SESSION_EXPIRED', 'No session');
      try {
        const res = await refreshHttp.post<Envelope<AuthTokens>>('/auth/refresh', { refreshToken: tokens.refreshToken });
        await tokenStore.set(res.data.data);
        return res.data.data;
      } catch (error) {
        const apiError = toApiError(error);
        if (apiError.status === 401) {
          await tokenStore.clear();
          throw new ApiError(401, 'SESSION_EXPIRED', apiError.message);
        }
        throw apiError;
      }
    })().finally(() => {
      refreshing = null;
    });
  }
  return refreshing;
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

    try {
      const tokens = await refreshTokens();
      return http.request(authorize(config, tokens.accessToken));
    } catch (refreshError) {
      const apiError = toApiError(refreshError);
      if (apiError.code !== 'SESSION_EXPIRED') throw apiError;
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
