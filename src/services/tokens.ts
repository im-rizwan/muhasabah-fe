import type { AuthTokens, User } from '@/api/types';
import { secureStorage } from './secure-storage';

const ACCESS_KEY = 'muhasabah.accessToken';
const REFRESH_KEY = 'muhasabah.refreshToken';
const LAST_EMAIL_KEY = 'muhasabah.lastEmail';
const LAST_ACTIVE_KEY = 'muhasabah.lastActiveAt';
const LAST_KEPT_KEY = 'muhasabah.lastKept';
const SESSION_USER_KEY = 'muhasabah.sessionUser';
const SIGN_UP_KEY = 'muhasabah.signUp';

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

  /**
   * Takes a pair another browser tab has already saved (web only): memory
   * only, because writing it back could overwrite a newer pair that tab
   * saved since.
   */
  adopt(tokens: AuthTokens): void {
    current = tokens;
    loaded = true;
  },

  /** Ends the session on this device: the tokens and the account kept with them (sessionUserStore). */
  clear(): Promise<void> {
    current = null;
    loaded = true;
    return persist(() =>
      Promise.all([secureStorage.remove(ACCESS_KEY), secureStorage.remove(REFRESH_KEY), secureStorage.remove(SESSION_USER_KEY)])
    );
  },
};

/** A stored account that still has what the app relies on (an older or damaged copy is ignored). */
function parseUser(raw: string | null): User | null {
  if (!raw) return null;
  try {
    const user = JSON.parse(raw) as Partial<User> | null;
    if (!user || typeof user.id !== 'string' || typeof user.email !== 'string') return null;
    return user as User;
  } catch {
    return null;
  }
}

/**
 * The account the stored tokens belong to, as the server last described it,
 * so the app can open on the device's data when the session can't be checked
 * at launch (offline, or the server still waking). Kept in the keychain with
 * the tokens (it holds the person's email and place), written in the same
 * order as their `set`s and `clear`s, and removed by `tokenStore.clear()`.
 */
export const sessionUserStore = {
  async load(): Promise<User | null> {
    // Wait for writes already queued, so a launch never reads a copy that is being replaced or removed
    await writes;
    return parseUser(await secureStorage.get(SESSION_USER_KEY));
  },
  set(user: Partial<User>): Promise<void> {
    return persist(() => secureStorage.set(SESSION_USER_KEY, JSON.stringify(user)));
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

/** A sign-up that waits for its code (features/auth/begun.ts): the address, its number and when the code went out. */
export interface BegunSignUp {
  email: string;
  signUp: string;
  sentAt: number;
}
export const signUpStore = {
  async get(): Promise<BegunSignUp | null> {
    await writes;
    try {
      const it = JSON.parse((await secureStorage.get(SIGN_UP_KEY)) ?? 'null') as Partial<BegunSignUp> | null;
      return it && typeof it.email === 'string' && typeof it.signUp === 'string' && typeof it.sentAt === 'number' ? (it as BegunSignUp) : null;
    } catch {
      return null;
    }
  },
  set: (it: BegunSignUp) => persist(() => secureStorage.set(SIGN_UP_KEY, JSON.stringify(it))),
  clear: () => persist(() => secureStorage.remove(SIGN_UP_KEY)),
};

/** Whose entries this device still holds, locked, also after the server signed it out. Only an id. */
export const lastKeptStore = {
  get: () => secureStorage.get(LAST_KEPT_KEY),
  set: (userId: string) => secureStorage.set(LAST_KEPT_KEY, userId),
  clear: () => secureStorage.remove(LAST_KEPT_KEY),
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
