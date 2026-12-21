import type { AuthTokens } from './types';

/**
 * The web app's tabs share one session in localStorage, and the server
 * refuses a refresh token that has already been used. So only one tab
 * refreshes at a time: the others wait for the lock, then find the new pair
 * already saved (storedTokens) and use it instead of spending the old token.
 *
 * Browsers without Web Locks (very old ones) refresh without it; the storage
 * event in session-sync.web.ts still hands the new pair to the other tabs.
 */
const LOCK = 'muhasabah.refresh';
const ACCESS_KEY = 'muhasabah.accessToken';
const REFRESH_KEY = 'muhasabah.refreshToken';

export function withRefreshLock<T>(run: () => Promise<T>): Promise<T> {
  const locks = typeof navigator !== 'undefined' ? navigator.locks : undefined;
  if (!locks?.request) return run();
  return locks.request(LOCK, run) as Promise<T>;
}

export function storedTokens(): AuthTokens | null | undefined {
  let s: Storage | null;
  try {
    s = globalThis.localStorage ?? null;
  } catch {
    return undefined;
  }
  if (!s) return undefined;
  const accessToken = s.getItem(ACCESS_KEY);
  const refreshToken = s.getItem(REFRESH_KEY);
  return accessToken && refreshToken ? { accessToken, refreshToken } : null;
}
