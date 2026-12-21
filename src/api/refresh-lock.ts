import type { AuthTokens } from './types';

/**
 * On the phone one app holds the session, so a refresh needs no lock beyond
 * the single-flight in refreshTokens. The web app's tabs share one session;
 * refresh-lock.web.ts coordinates them.
 */
export function withRefreshLock<T>(run: () => Promise<T>): Promise<T> {
  return run();
}

/** The session as another tab last saved it; `undefined` means there are no other tabs to ask. */
export function storedTokens(): AuthTokens | null | undefined {
  return undefined;
}
