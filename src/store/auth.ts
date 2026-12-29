import { AppState } from 'react-native';
import { create } from 'zustand';
import { authApi } from '@/api/auth';
import { answersHere, refreshSettled, setSessionExpiredHandler } from '@/api/client';
import { ApiError, isApiError } from '@/api/errors';
import type { AccountAnswer, AuthResponse, User } from '@/api/types';
import { queryClient } from '@/api/query-client';
import { onServerAwake } from '@/api/wake';
import { forgetBegun } from '@/features/auth/begun';
import { carryEmail } from '@/features/auth/carried-email';
import { forgetReturnTo } from '@/features/web/return-to';
import { keep, onRecords } from '@/ledger/here';
import type { Account } from '@/ledger/keep';
import { forgetChoices, forgetOthers } from '@/services/personal';
import { lastActiveStore, lastEmailStore, lastKeptStore, SESSION_LIFETIME_MS, sessionUserStore, tokenStore } from '@/services/tokens';
import { discardQueueOnSignOut, setSyncOwnerResolver } from '@/sync';
import { onReconnect } from '@/sync/connection';
import { unfinished } from '@/services/unfinished';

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
  /**
   * Set when launch couldn't reach the server (offline or waking) and there
   * was no copy of the account on the device to open with.
   */
  bootError: ApiError | null;
  /**
   * True while signed in on the copy of the account kept on the device,
   * because the session couldn't be checked at launch (offline, or the server
   * still waking). The check keeps running in the background until it gets an answer.
   */
  sessionUnchecked: boolean;

  boot: () => Promise<void>;
  /** Stores a new session from login, verify-email, reset or change password. */
  startSession: (response: AuthResponse) => Promise<void>;
  setUser: (user: User) => void;
  /**
   * Signs this device out. `everywhere` after logout-all; `local` skips the
   * server call. `keepEntries`: the person didn't choose it, so this device
   * keeps their key and entries, locked, until they sign in again.
   */
  signOut: (options?: { reason?: SignedOutReason; local?: boolean; keepEntries?: boolean; losing?: boolean }) => Promise<void>;
  /** After the account is deleted: forget everything, including the last email. */
  forgetAccount: () => Promise<void>;
  /** The sheet signed in again: release the requests that were waiting. */
  completeReauth: (response: AuthResponse) => Promise<void>;
  /** The person left the sheet ("Forgot password?"): fail the waiting requests and sign out. */
  abandonReauth: () => Promise<void>;
  clearSignedOutReason: () => void;
}

/**
 * True while signing out, or while everything of a deleted account goes. A refresh refused meanwhile (the last try to send
 * queued writes) fails at once instead of opening "Please sign in again".
 */
let signingOut = false;
/** Settles when that is over, however it went. */
let signOutOver: Promise<void> = Promise.resolve();
/** Someone is leaving, until what this gives is called: meanwhile nothing opens their entries again. */
function startLeaving(): () => void {
  let over!: () => void;
  signingOut = true;
  signOutOver = new Promise((resolve) => (over = resolve));
  return () => {
    signingOut = false;
    over();
  };
}
/** Whose account was deleted, until everything of it is gone: "Try again" comes when nobody is signed in any more. */
let deleted: string | null = null;

/**
 * How long sign-out waits for a refresh still out (refreshHttp allows 30 s
 * against a waking server). After that it logs out with the token it has.
 */
const SIGN_OUT_REFRESH_WAIT_MS = 3_000;

/**
 * At launch, how long to wait for the session check before opening on the
 * copy of the account kept on the device. Long enough for an awake server to
 * answer (so a session ended elsewhere still lands on Sign in), short enough
 * that an offline or waking launch opens at once.
 */
export const BOOT_GRACE_MS = 2_000;
/** Gaps between background session checks while the server can't be reached; reconnecting, waking or foregrounding checks at once. */
export const SESSION_RECHECK_DELAYS_MS = [5_000, 10_000, 20_000, 30_000, 60_000];

/** The server refused the session: launch goes to Sign in; mid-use, the client has already shown "sign in again". */
function isSessionRefused(error: unknown): boolean {
  return isApiError(error) && (error.code === 'SESSION_EXPIRED' || error.status === 401);
}

/** Away longer than the refresh token lives: the session has surely ended (screen 30). */
async function awayTooLong(): Promise<boolean> {
  const lastActive = await lastActiveStore.get();
  return lastActive !== null && Date.now() - lastActive > SESSION_LIFETIME_MS;
}

/** Bumped by every launch check, sign-in and sign-out, so a launch check that answers after one of them changes nothing. */
let epoch = 0;

/** Stops the background session check, if one is running. */
let stopSessionCheck: (() => void) | null = null;

function stopCheckingSession(): void {
  stopSessionCheck?.();
  stopSessionCheck = null;
}

/** What the server knows of a person. The rest of a `User` is theirs, and is kept with their entries. */
const accountOf = ({ id, email, isEmailVerified, lastLoginAt, isActive, createdAt, updatedAt }: AccountAnswer): Account => ({ id, email, isEmailVerified, lastLoginAt, isActive, createdAt, updatedAt });

/** Keeps the account on the device (with the tokens) while it is the one signed in. */
function keepUser(user: User): void {
  if (!tokenStore.get()) return;
  sessionUserStore.set(answersHere() ? accountOf(user) : user).catch(() => undefined);
}

/** Opens the person's entries on this device. Gives who they are, with what they said about themselves. */
async function opened(user: AccountAnswer): Promise<User> {
  forgetOthers(user.id);
  if (!answersHere()) return user as User;
  await Promise.all([keep.open(accountOf(user)), lastKeptStore.set(user.id)]);
  return keep.person();
}

/**
 * Signed in on the device's copy of the account: keep asking the server for
 * the session until it answers. `first` is the launch check, still out.
 *
 * - An answer replaces the copy with the server's account.
 * - A refused session needs nothing here: the request already went through
 *   the client's refresh, which shows "Please sign in again" over the open
 *   screen (signing in there retries it; leaving signs out).
 * - No answer (offline, timed out, still waking, a 5xx): asked again after a
 *   growing gap, and at once when the connection returns, the server wakes or
 *   the app comes to the foreground.
 */
function keepCheckingSession(userId: string, first: Promise<AccountAnswer> | null): void {
  stopCheckingSession();
  let stopped = false;
  let inFlight = false;
  let attempt = 0;
  let timer: ReturnType<typeof setTimeout> | null = null;

  const stillOurs = () => {
    const state = useAuthStore.getState();
    return !stopped && state.status === 'signedIn' && state.user?.id === userId;
  };
  const watch = (check: Promise<AccountAnswer>) => {
    inFlight = true;
    check.then(
      (user) => {
        inFlight = false;
        if (!stillOurs()) return;
        stopCheckingSession();
        void opened(user).then((person) => {
          if (useAuthStore.getState().user?.id !== person.id) return;
          useAuthStore.setState({ user: person, sessionUnchecked: false });
          keepUser(person);
        });
      },
      (error: unknown) => {
        inFlight = false;
        if (!stillOurs()) return;
        if (isSessionRefused(error)) {
          stopCheckingSession();
          return;
        }
        const delay = SESSION_RECHECK_DELAYS_MS[Math.min(attempt, SESSION_RECHECK_DELAYS_MS.length - 1)];
        attempt += 1;
        if (timer) clearTimeout(timer);
        timer = setTimeout(checkNow, delay);
      }
    );
  };
  const checkNow = () => {
    if (inFlight || !stillOurs()) return;
    if (timer) clearTimeout(timer);
    timer = null;
    watch(authApi.session());
  };

  const unsubscribers = [
    onReconnect(checkNow),
    onServerAwake(checkNow),
    (() => {
      const sub = AppState.addEventListener('change', (state) => {
        if (state === 'active') checkNow();
      });
      return () => sub.remove();
    })(),
  ];
  stopSessionCheck = () => {
    stopped = true;
    if (timer) clearTimeout(timer);
    for (const unsubscribe of unsubscribers) unsubscribe();
  };
  if (first) watch(first);
  else {
    // Called right after a check failed: wait before the next one (reconnect, wake or foreground still check at once)
    attempt = 1;
    timer = setTimeout(checkNow, SESSION_RECHECK_DELAYS_MS[0]);
  }
}

type Settled<T> = { ok: true; value: T } | { ok: false; error: unknown };

/** The check's outcome, or null if it hasn't settled within `ms` (null: wait for it). */
async function settledWithin<T>(check: Promise<T>, ms: number | null): Promise<Settled<T> | null> {
  const settled = check.then(
    (value): Settled<T> => ({ ok: true, value }),
    (error: unknown): Settled<T> => ({ ok: false, error })
  );
  if (ms === null) return settled;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<null>((resolve) => {
    timer = setTimeout(() => resolve(null), ms);
  });
  try {
    return await Promise.race([settled, late]);
  } finally {
    clearTimeout(timer);
  }
}

/** Releases requests waiting on the "sign in again" sheet with a failure, and closes it. */
function rejectPendingReauth(pending: Reauth | null): void {
  pending?.reject(new ApiError(401, 'SESSION_EXPIRED', 'Signed out'));
}

/** One after another, each whatever became of the ones before. Then throws the first thing that went wrong. */
async function everyOne(...steps: (() => Promise<unknown>)[]): Promise<void> {
  const failed: unknown[] = [];
  for (const step of steps) {
    try {
      await step();
    } catch (error) {
      failed.push(error);
    }
  }
  if (failed.length) throw failed[0];
}

/** What the phone refused to remove the last time, before anything of it is read. Refused again, it waits for the next start. */
async function finishLeaving(): Promise<void> {
  for (const [id, { records, stays, session, deleted }] of unfinished.all()) {
    await everyOne(
      ...(records ? [() => keep.finish(id)] : []),
      ...(stays ? [] : [async () => void ((await lastKeptStore.get()) === id && (await lastKeptStore.clear()))]),
      ...(session ? [tokenStore.clear] : []),
      ...(session && deleted ? [lastEmailStore.clear, lastActiveStore.clear] : []),
      async () => void (deleted && forgetChoices(id))
    ).then(
      () => unfinished.done(id),
      () => undefined
    );
  }
}

export const useAuthStore = create<AuthState>((set, get) => ({
  status: 'booting',
  user: null,
  signedOutReason: null,
  lastEmail: null,
  reauth: null,
  bootError: null,
  sessionUnchecked: false,

  boot: async () => {
    // Opened by a link or a widget while they leave: their session is still there, and starting on it would open their entries again
    if (signingOut) {
      await signOutOver;
      if (get().status === 'signedOut') return;
    }
    const run = ++epoch;
    set({ bootError: null });
    await finishLeaving();
    const [tokens, lastEmail] = await Promise.all([tokenStore.load(), lastEmailStore.get()]);
    if (run !== epoch) return;
    set({ lastEmail });
    // The session of someone who left, refused once more: theirs isn't opened again unless they sign in
    if (!tokens || unfinished.all().some(([, { session }]) => session)) {
      // Someone's records may still be here, locked, because they weren't sent
      forgetOthers(await lastKeptStore.get());
      if (run !== epoch) return;
      set({ status: 'signedOut', user: null });
      return;
    }
    const [kept, away] = await Promise.all([sessionUserStore.load(), awayTooLong()]);
    const check = authApi.session();
    // Settles the launch check's outcome, so an unanswered check never surfaces as an unhandled rejection
    check.catch(() => undefined);

    const signedIn = async (user: AccountAnswer) => {
      const person = await opened(user);
      if (run !== epoch) return;
      set({ status: 'signedIn', user: person, sessionUnchecked: false });
      keepUser(person);
    };
    const sessionEnded = async () => {
      // At launch there is nothing on screen to lose, so go to Sign in rather than the sheet
      await tokenStore.clear();
      await keep.close();
      set({ status: 'signedOut', user: null, signedOutReason: away ? 'ended' : null });
    };
    /** Opens on the device's copy and keeps checking in the background (flows/14: the app works offline). */
    const openOnDevice = async (user: AccountAnswer, pending: Promise<AccountAnswer> | null) => {
      const person = await opened(user);
      if (run !== epoch) return;
      set({ status: 'signedIn', user: person, sessionUnchecked: true });
      keepCheckingSession(user.id, pending);
    };

    // Recently active with a copy on the device: give the check a moment, then open without it.
    // Away longer than a session lasts, wait for the answer, so an ended session lands on Sign in (screen 30).
    const outcome = kept && !away ? await settledWithin(check, BOOT_GRACE_MS) : await settledWithin(check, null);
    // Signed in, out or launched again meanwhile: that outcome wins
    if (run !== epoch) return;
    if (outcome?.ok) {
      await signedIn(outcome.value);
      return;
    }
    if (outcome && isSessionRefused(outcome.error)) {
      await sessionEnded();
      return;
    }
    if (kept) {
      // No answer yet (offline, timed out, the server still waking): the person's data is on this device
      await openOnDevice(kept, outcome ? null : check);
      return;
    }
    const error = outcome?.error;
    set({ bootError: isApiError(error) ? error : new ApiError(0, 'NETWORK_ERROR', String(error)) });
  },

  startSession: async (response) => {
    epoch += 1;
    stopCheckingSession();
    carryEmail('');
    forgetBegun();
    unfinished.signedIn(response.user.id);
    await tokenStore.set(response.tokens);
    await Promise.all([lastEmailStore.set(response.user.email), lastActiveStore.set()]);
    const user = await opened(response.user);
    keepUser(user);
    set({ status: 'signedIn', user, signedOutReason: null, lastEmail: user.email, sessionUnchecked: false });
  },

  setUser: (user) => {
    // The server's own answers hold the account alone
    const next = { ...get().user, ...user };
    set({ user: next });
    if (get().status !== 'signedIn') return;
    // Sign in fills in the address they have now
    if (next.email !== get().lastEmail) {
      set({ lastEmail: next.email });
      lastEmailStore.set(next.email).catch(() => undefined);
    }
    keepUser(next);
    // Not again while they leave
    if (answersHere() && !signingOut) void keep.open(accountOf(next));
  },

  signOut: async ({ reason = null, local = false, keepEntries = false, losing = false } = {}) => {
    const gone = startLeaving();
    epoch += 1;
    stopCheckingSession();
    forgetReturnTo();
    const leaving = get().user?.id;
    try {
      // Requests held by the sheet fail now; they would otherwise wait for good
      rejectPendingReauth(get().reauth);
      set({ reauth: null });
      const tokens = tokenStore.get();
      // Writes saved offline belong to this session: one short last try to send
      // them while it is still valid, then they are cleared (docs/ARCHITECTURE.md)
      // A step the phone refuses doesn't keep the next from being done. Then it says so, and pressing again does the rest.
      await everyOne(
        () => discardQueueOnSignOut({ tryFirst: !!tokens && !local }),
        async () => {
          if (keepEntries) await keep.close();
          // What couldn't be sent stays on the device, locked, unless they said that it may go
          else if (await keep.leave({ tryFirst: !!tokens && !local, losing, who: leaving })) await lastKeptStore.clear();
        }
      );
      if (tokens && !local) {
        // That last try may have started a refresh, which rotates the refresh token: wait for it, so
        // the logout ends the session's newest token (a refresh refused meanwhile leaves none to end).
        // Only briefly: past that the logout is best effort with the token stored now.
        await refreshSettled(SIGN_OUT_REFRESH_WAIT_MS);
        const current = tokenStore.get();
        // End the session on this device before asking the server to: a refresh that answers from
        // here on finds its session gone and stores nothing (refreshTokens checks), and the keychain
        // writes run in order (tokenStore), so its tokens can never land after the clear. Refused by the phone,
        // it is tried once more below; the server is told either way
        await tokenStore.clear().catch(() => undefined);
        // Best effort, and public (the refresh token is in the body): signed out locally whatever the server says
        if (current) await authApi.logout(current.refreshToken).catch(() => undefined);
      }
      await tokenStore.clear();
      queryClient.clear();
      const pending = get().reauth;
      set({ status: 'signedOut', user: null, signedOutReason: reason, reauth: null, sessionUnchecked: false });
      rejectPendingReauth(pending);
      if (leaving) unfinished.done(leaving);
    } catch (error) {
      // Still open: it stopped before anything was to go, and they go on as before
      if (leaving && !keep.has(leaving)) unfinished.note(leaving, { records: keep.leaves(leaving), stays: keepEntries || keep.stays(leaving), session: true, deleted: false });
      throw error;
    } finally {
      gone();
    }
  },

  forgetAccount: async () => {
    const gone = startLeaving();
    try {
      epoch += 1;
      stopCheckingSession();
      rejectPendingReauth(get().reauth);
      const { user } = get();
      if (user) {
        forgetChoices(user.id);
        deleted = user.id;
      }
      // The account is gone on the server. So everything goes here that can, and nobody stays signed in
      const refused = await everyOne(
        () => discardQueueOnSignOut({ tryFirst: false }),
        () => keep.leave({ tryFirst: false, losing: true, who: user?.id }),
        lastKeptStore.clear,
        tokenStore.clear,
        lastEmailStore.clear,
        lastActiveStore.clear
      ).then(
        () => null,
        (error: unknown) => ({ error })
      );
      queryClient.clear();
      const pending = get().reauth;
      set({ status: 'signedOut', user: null, signedOutReason: null, lastEmail: null, reauth: null, sessionUnchecked: false });
      rejectPendingReauth(pending);
      if (refused) {
        if (deleted) unfinished.note(deleted, { records: true, stays: false, session: true, deleted: true });
        throw refused.error;
      }
      if (deleted) unfinished.done(deleted);
      deleted = null;
    } finally {
      gone();
    }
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
    await get().signOut({ local: true, keepEntries: true });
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

// Entries came from another device, or this one just got its key: what the person said about themselves may be new
onRecords(() => {
  const { status, user } = useAuthStore.getState();
  if (status === 'signedIn' && user && answersHere()) useAuthStore.setState({ user: keep.person() });
});
