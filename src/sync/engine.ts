import { useEffect } from 'react';
import { AppState } from 'react-native';
import { answersHere, dispatch, http } from '@/api/client';
import type { Envelope } from '@/api/types';
import { onServerAwake } from '@/api/wake';
import { queryClient } from '@/api/query-client';
import { toast } from '@/components/ui/Toast';
import { createKeyValueStorage } from '@/services/kv-storage';
import { checkConnection, installConnectionObserver, isReachable, markUnreachable, onReconnect, useSyncStatus } from './connection';
import { Outbox } from './outbox';

/** Bounded last try to send pending writes when signing out. */
const SIGN_OUT_DRAIN_MS = 4_000;

// PROPOSED copy for the rejection; the sync error is the design's (TD-Sync-error).
export const SYNC_MESSAGES = {
  offlineSuffix: ' · saved on this device, will sync',
  syncError: 'Couldn’t sync. Your entries are safe on this device.',
  retry: 'Retry',
  rejected: 'One change couldn’t be saved, so it was undone.',
} as const;

installConnectionObserver(http);

let ownerResolver: (() => string | null) | null = null;

/**
 * Tells the queue who is signed in, so each write is stamped with the account
 * that made it (the auth store registers this). Only that account sends it.
 */
export function setSyncOwnerResolver(resolver: (() => string | null) | null): void {
  ownerResolver = resolver;
}

const storage = createKeyValueStorage('muhasabah.sync');

/** The app's one write queue. Screens use `useOfflineMutation`, not this directly. */
export const outbox = new Outbox({
  storage,
  queryClient,
  // A write goes to this device's own records first, with or without internet
  canSend: () => answersHere() || isReachable(),
  currentOwner: () => (ownerResolver ? ownerResolver() : undefined),
  send: async ({ method, path, body, idempotencyKey, signal }) => {
    const res = await dispatch<Envelope<unknown>>({
      method,
      url: path,
      data: body,
      headers: { 'Idempotency-Key': idempotencyKey },
      signal,
    });
    return res.data?.data;
  },
});

useSyncStatus.setState({
  pendingCount: outbox.pendingCount,
  needsAttention: outbox.parkedCount,
  lastSyncedAt: outbox.lastSyncedAt,
  // Reported once, so Settings can say that unsent writes won't survive closing the app
  storedOnDevice: storage.persistent,
});

// The calm sync error shows once per run of failures, not on every retry, and
// once more when a write parks. A write parked again by the slow automatic
// retry doesn't show it again until something gets through or Retry is pressed.
// Writes that don't depend on a failing one go on meanwhile; one of those
// getting through ends the run only once nothing left has failed.
let errorShown = false;
let parkShown = false;

function resetSyncErrorToast(): void {
  errorShown = false;
  parkShown = false;
}

outbox.subscribe((event) => {
  switch (event.type) {
    case 'changed':
      // What waits for the server is known by the records themselves (ledger/here.ts)
      if (!answersHere()) useSyncStatus.setState({ pendingCount: event.pending, needsAttention: event.parked });
      break;
    case 'reset':
      // Nothing of the last account's status carries over
      resetSyncErrorToast();
      useSyncStatus.setState({ state: isReachable() ? 'online' : 'offline', lastSyncedAt: null, needsAttention: 0 });
      break;
    case 'syncing':
      if (isReachable()) useSyncStatus.setState({ state: 'syncing' });
      break;
    case 'sent':
      if (!outbox.entries.some((e) => e.parked || e.attempts > 0)) resetSyncErrorToast();
      if (!answersHere()) useSyncStatus.setState({ lastSyncedAt: outbox.lastSyncedAt });
      break;
    case 'offline':
      markUnreachable();
      break;
    case 'failed':
      useSyncStatus.setState({ state: 'error' });
      // A 401 is already handled by the "sign in again" sheet
      // A failed wake already shows the waking note (features/shared/server-waking.tsx)
      if (!errorShown && event.error.status !== 401 && !event.error.isWaking) {
        errorShown = true;
        showSyncError();
      }
      break;
    case 'parked':
      useSyncStatus.setState({ state: 'error' });
      if (!parkShown && event.error.status !== 401 && !event.error.isWaking) {
        errorShown = true;
        parkShown = true;
        showSyncError();
      }
      break;
    case 'rejected':
      toast.show({ message: SYNC_MESSAGES.rejected, icon: 'alert' });
      break;
    case 'drained':
      // Parked writes still need attention (Settings › Connection, Retry): the run of failures goes on
      if (!outbox.parkedCount) resetSyncErrorToast();
      if (isReachable()) useSyncStatus.setState({ state: outbox.parkedCount ? 'error' : 'online' });
      break;
  }
});

/** The design's sync error: default tone (a failed sync loses nothing), with Retry. */
export function showSyncError(): void {
  toast.show({ message: SYNC_MESSAGES.syncError, icon: 'alert', action: SYNC_MESSAGES.retry, onAction: () => void retrySync() });
}

/** Retry now (the toast's Retry, Settings): checks the connection first if it was down, and tries parked writes again. */
export async function retrySync(): Promise<void> {
  // The person asked: if it fails again, say so again
  resetSyncErrorToast();
  if (!isReachable() && !(await checkConnection())) return;
  await outbox.retry({ parked: true });
  await sendRecords?.();
}
let sendRecords: (() => Promise<void>) | null = null;
/** What else Retry sends: the records on this device (ledger/here.ts). */
export function alsoRetry(send: typeof sendRecords): void {
  sendRecords = send;
}

/**
 * Sign-out: one bounded last try to send pending writes, then the queue is
 * cleared so nothing is sent under the next account. Resolves with the
 * number discarded unsent (they are lost; see docs/ARCHITECTURE.md).
 */
export function discardQueueOnSignOut(options: { tryFirst: boolean }): Promise<number> {
  if (!options.tryFirst) {
    const left = outbox.pendingCount;
    outbox.clear();
    return Promise.resolve(left);
  }
  return outbox.drainForSignOut(SIGN_OUT_DRAIN_MS);
}

/**
 * Registers every offline mutation (src/sync/definitions.ts) before the queue
 * restored from the device is sent. Required here rather than imported at the
 * top: mutation modules import `@/sync`, which imports this file.
 */
function loadDefinitions(): void {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('./definitions');
}

/**
 * Runs the queue while someone is signed in: sends for this person (parked
 * writes get fresh attempts on attach), and retries everything, parked writes
 * included, when the app comes to the foreground and when the connection
 * returns. While open, parked writes are also retried every PARKED_RETRY_MS
 * (the outbox does that). Mounted once, in the signed-in layout.
 */
export function useSyncEngine(userId: string | null | undefined): void {
  useEffect(() => {
    if (!userId) return undefined;
    loadDefinitions();
    outbox.attach(userId);
    const stopReconnect = onReconnect(() => void outbox.retry({ parked: true }));
    // The server answered after sleeping: writes held while it started (a 503 from Render's proxy) go now
    const stopAwake = onServerAwake(() => {
      if (isReachable()) void outbox.retry({ parked: true });
    });
    const appState = AppState.addEventListener('change', (next) => {
      if (next !== 'active') return;
      // When the server is back, checkConnection's reconnect retries
      if (isReachable()) void outbox.retry({ parked: true });
      else void checkConnection();
    });
    return () => {
      stopReconnect();
      stopAwake();
      appState.remove();
      outbox.detach();
    };
  }, [userId]);
}
