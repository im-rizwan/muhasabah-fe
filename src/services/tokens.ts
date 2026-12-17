import type { AuthTokens } from '@/api/types';
import { secureStorage } from './secure-storage';

const ACCESS_KEY = 'muhasabah.accessToken';
const REFRESH_KEY = 'muhasabah.refreshToken';
const LAST_EMAIL_KEY = 'muhasabah.lastEmail';
const LAST_ACTIVE_KEY = 'muhasabah.lastActiveAt';

/**
 * The session's tokens: held in memory for requests, persisted in the
 * keychain so the app stays signed in between launches. The refresh token
 * rotates on every refresh, so it is written back each time.
 *
 * Memory changes at once; keychain writes run one after another, in the
 * order `set` and `clear` were called. expo-secure-store doesn't promise to
 * run its calls in order, so without this a `set` from a late refresh could
 * land after the `clear` of sign-out and sign the ended session back in at
 * the next launch.
 */
let current: AuthTokens | null = null;
let loaded = false;
/** The keychain writes queued so far; each runs once the one before has settled. */
let writes: Promise<void> = Promise.resolve();

function persist(write: () => Promise<unknown>): Promise<void> {
  const next = writes.then(write).then(() => undefined);
  // A failed write doesn't stop the ones after it; the caller still sees its own failure
  writes = next.catch(() => undefined);
  return next;
}

export const tokenStore = {
  /** Reads persisted tokens once at launch. */
  async load(): Promise<AuthTokens | null> {
    if (!loaded) {
      const [accessToken, refreshToken] = await Promise.all([secureStorage.get(ACCESS_KEY), secureStorage.get(REFRESH_KEY)]);
      // A set or clear made while reading wins over what was read
      if (!loaded) current = accessToken && refreshToken ? { accessToken, refreshToken } : null;
      loaded = true;
    }
    return current;
  },

  get(): AuthTokens | null {
    return current;
  },

  set(tokens: AuthTokens): Promise<void> {
    current = tokens;
    loaded = true;
    return persist(() => Promise.all([secureStorage.set(ACCESS_KEY, tokens.accessToken), secureStorage.set(REFRESH_KEY, tokens.refreshToken)]));
  },

  clear(): Promise<void> {
    current = null;
    loaded = true;
    return persist(() => Promise.all([secureStorage.remove(ACCESS_KEY), secureStorage.remove(REFRESH_KEY)]));
  },
};

/**
 * The email last used on this device, to prefill Sign in after a session
 * ends (screens 30, 55). Removed when the account is deleted.
 */
export const lastEmailStore = {
  get: () => secureStorage.get(LAST_EMAIL_KEY),
  set: (email: string) => secureStorage.set(LAST_EMAIL_KEY, email),
  clear: () => secureStorage.remove(LAST_EMAIL_KEY),
};

/**
 * When the app last talked to the server while signed in. A refresh that
 * fails more than 7 days later is "You've been signed out" (screen 30): the
 * refresh token lives 7 days (JWT_REFRESH_EXPIRES_IN).
 */
export const lastActiveStore = {
  async get(): Promise<number | null> {
    const raw = await secureStorage.get(LAST_ACTIVE_KEY);
    const n = raw ? Number(raw) : NaN;
    return Number.isFinite(n) ? n : null;
  },
  set: (at: number = Date.now()) => secureStorage.set(LAST_ACTIVE_KEY, String(at)),
  clear: () => secureStorage.remove(LAST_ACTIVE_KEY),
};

export const SESSION_LIFETIME_MS = 7 * 24 * 60 * 60 * 1000;
