import { create } from 'zustand';
import { authApi } from '@/api/auth';
import { refreshSettled, setSessionExpiredHandler } from '@/api/client';
import { ApiError, isApiError } from '@/api/errors';
import type { AuthResponse, User } from '@/api/types';
import { queryClient } from '@/api/query-client';
import { lastActiveStore, lastEmailStore, SESSION_LIFETIME_MS, tokenStore } from '@/services/tokens';
import { discardQueueOnSignOut, setSyncOwnerResolver } from '@/sync';

export type AuthStatus = 'booting' | 'signedOut' | 'signedIn';

/**
 * Why the person is looking at Sign in, which picks its notice:
 * - ended: away more than 7 days (screen 30)
 * - everywhere: they chose "Sign out everywhere" (screen 54)
 */
export type SignedOutReason = 'ended' | 'everywhere' | null;

interface Reauth {
  email: string;
  resolve: () => void;
  reject: (error: Error) => void;
}

interface AuthState {
  status: AuthStatus;
  user: User | null;
  signedOutReason: SignedOutReason;
  /** The email to prefill on Sign in. */
  lastEmail: string | null;
  /** Set while "Please sign in again" (screen 55) is showing. */
  reauth: Reauth | null;
  /** Set when launch couldn't reach the server (offline or waking). */
  bootError: ApiError | null;

  boot: () => Promise<void>;
  /** Stores a new session from login, verify-email, reset or change password. */
  startSession: (response: AuthResponse) => Promise<void>;
  setUser: (user: User) => void;
  /** Signs this device out. `everywhere` after logout-all; `local` skips the server call. */
  signOut: (options?: { reason?: SignedOutReason; local?: boolean }) => Promise<void>;
  /** After the account is deleted: forget everything, including the last email. */
  forgetAccount: () => Promise<void>;
  /** The sheet signed in again: release the requests that were waiting. */
  completeReauth: (response: AuthResponse) => Promise<void>;
  /** The person left the sheet ("Forgot password?"): fail the waiting requests and sign out. */
  abandonReauth: () => Promise<void>;
  clearSignedOutReason: () => void;
}

/**
 * True while signing out. A refresh refused meanwhile (the last try to send
 * queued writes) fails at once instead of opening "Please sign in again".
 */
let signingOut = false;

/**
 * How long sign-out waits for a refresh still out (refreshHttp allows 30 s
 * against a waking server). After that it logs out with the token it has.
 */
const SIGN_OUT_REFRESH_WAIT_MS = 3_000;

/** Releases requests waiting on the "sign in again" sheet with a failure, and closes it. */
function rejectPendingReauth(pending: Reauth | null): void {
  pending?.reject(new ApiError(401, 'SESSION_EXPIRED', 'Signed out'));
}

export const useAuthStore = create<AuthState>((set, get) => ({
  status: 'booting',
  user: null,
  signedOutReason: null,
  lastEmail: null,
  reauth: null,
  bootError: null,

  boot: async () => {
    set({ bootError: null });
    const [tokens, lastEmail] = await Promise.all([tokenStore.load(), lastEmailStore.get()]);
    set({ lastEmail });
    if (!tokens) {
      set({ status: 'signedOut', user: null });
      return;
    }
    try {
      const user = await authApi.session();
      set({ status: 'signedIn', user });
    } catch (error) {
      if (isApiError(error) && (error.code === 'SESSION_EXPIRED' || error.status === 401)) {
        // At launch there is nothing on screen to lose, so go to Sign in rather than the sheet
        const lastActive = await lastActiveStore.get();
        const away = lastActive !== null && Date.now() - lastActive > SESSION_LIFETIME_MS;
        await tokenStore.clear();
        set({ status: 'signedOut', user: null, signedOutReason: away ? 'ended' : null });
        return;
      }
      set({ bootError: isApiError(error) ? error : new ApiError(0, 'NETWORK_ERROR', String(error)) });
    }
  },

  startSession: async (response) => {
    await tokenStore.set(response.tokens);
    await Promise.all([lastEmailStore.set(response.user.email), lastActiveStore.set()]);
    set({ status: 'signedIn', user: response.user, signedOutReason: null, lastEmail: response.user.email });
  },

  setUser: (user) => set({ user }),

  signOut: async ({ reason = null, local = false } = {}) => {
    signingOut = true;
    try {
      // Requests held by the sheet fail now; they would otherwise wait for good
      rejectPendingReauth(get().reauth);
      set({ reauth: null });
      const tokens = tokenStore.get();
      // Writes saved offline belong to this session: one short last try to send
      // them while it is still valid, then they are cleared (docs/ARCHITECTURE.md)
      await discardQueueOnSignOut({ tryFirst: !!tokens && !local });
      if (tokens && !local) {
        // That last try may have started a refresh, which rotates the refresh token: wait for it, so
        // the logout ends the session's newest token (a refresh refused meanwhile leaves none to end).
        // Only briefly: past that the logout is best effort with the token stored now.
        await refreshSettled(SIGN_OUT_REFRESH_WAIT_MS);
        const current = tokenStore.get();
        // End the session on this device before asking the server to: a refresh that answers from
        // here on finds its session gone and stores nothing (refreshTokens checks), and the keychain
        // writes run in order (tokenStore), so its tokens can never land after the clear
        await tokenStore.clear();
        // Best effort, and public (the refresh token is in the body): signed out locally whatever the server says
        if (current) await authApi.logout(current.refreshToken).catch(() => undefined);
      }
      await tokenStore.clear();
      queryClient.clear();
      const pending = get().reauth;
      set({ status: 'signedOut', user: null, signedOutReason: reason, reauth: null });
      rejectPendingReauth(pending);
    } finally {
      signingOut = false;
    }
  },

  forgetAccount: async () => {
    rejectPendingReauth(get().reauth);
    await discardQueueOnSignOut({ tryFirst: false });
    await Promise.all([tokenStore.clear(), lastEmailStore.clear(), lastActiveStore.clear()]);
    queryClient.clear();
    const pending = get().reauth;
    set({ status: 'signedOut', user: null, signedOutReason: null, lastEmail: null, reauth: null });
    rejectPendingReauth(pending);
  },

  completeReauth: async (response) => {
    await get().startSession(response);
    const pending = get().reauth;
    set({ reauth: null });
    pending?.resolve();
  },

  abandonReauth: async () => {
    const pending = get().reauth;
    set({ reauth: null });
    pending?.reject(new ApiError(401, 'SESSION_EXPIRED', 'Signed out'));
    await get().signOut({ local: true });
  },

  clearSignedOutReason: () => set({ signedOutReason: null }),
}));

/**
 * The client calls this when a refresh is refused mid-use: show screen 55
 * over whatever is open and wait. During launch there's no screen to keep, so
 * it fails straight away and `boot` routes to Sign in.
 */
setSessionExpiredHandler(() => {
  const state = useAuthStore.getState();
  if (state.status !== 'signedIn' || signingOut) {
    return Promise.reject(new ApiError(401, 'SESSION_EXPIRED', 'Session expired'));
  }
  return new Promise<void>((resolve, reject) => {
    useAuthStore.setState({
      reauth: { email: state.user?.email ?? state.lastEmail ?? '', resolve, reject },
    });
  });
});

// Each queued write is stamped with who made it, so it is only ever sent under that account
setSyncOwnerResolver(() => {
  const state = useAuthStore.getState();
  return state.status === 'signedIn' ? (state.user?.id ?? null) : null;
});
