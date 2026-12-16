import { useEffect } from 'react';
import { AppState } from 'react-native';
import { http } from '@/api/client';
import type { Envelope } from '@/api/types';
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

/** The app's one write queue. Screens use `useOfflineMutation`, not this directly. */
export const outbox = new Outbox({
  storage: createKeyValueStorage('muhasabah.sync'),
  queryClient,
  canSend: isReachable,
  send: async ({ method, path, body, idempotencyKey }) => {
    const res = await http.request<Envelope<unknown>>({
      method,
      url: path,
      data: body,
      headers: { 'Idempotency-Key': idempotencyKey },
    });
    return res.data?.data;
  },
});

useSyncStatus.setState({ pendingCount: outbox.pendingCount, lastSyncedAt: outbox.lastSyncedAt });

// The calm sync error shows once per run of failures, not on every retry
let errorShown = false;

outbox.subscribe((event) => {
  switch (event.type) {
    case 'changed':
      useSyncStatus.setState({ pendingCount: event.pending });
      break;
    case 'syncing':
      if (isReachable()) useSyncStatus.setState({ state: 'syncing' });
      break;
    case 'sent':
      errorShown = false;
      useSyncStatus.setState({ lastSyncedAt: outbox.lastSyncedAt });
      break;
    case 'offline':
      markUnreachable();
      break;
    case 'failed':
      useSyncStatus.setState({ state: 'error' });
      // A 401 is already handled by the "sign in again" sheet
      if (!errorShown && event.error.status !== 401) {
        errorShown = true;
        showSyncError();
      }
      break;
    case 'rejected':
      toast.show({ message: SYNC_MESSAGES.rejected, icon: 'alert' });
      break;
    case 'drained':
      errorShown = false;
      if (isReachable()) useSyncStatus.setState({ state: 'online' });
      break;
  }
});

/** The design's sync error: default tone (a failed sync loses nothing), with Retry. */
export function showSyncError(): void {
  toast.show({ message: SYNC_MESSAGES.syncError, icon: 'alert', action: SYNC_MESSAGES.retry, onAction: () => void retrySync() });
}

/** Retry now: checks the connection first if it was down. */
export async function retrySync(): Promise<void> {
  if (!isReachable() && !(await checkConnection())) return;
  await outbox.retry();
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
 * Runs the queue while someone is signed in: sends for this person, retries
 * when the app comes to the foreground and when the connection returns.
 * Mounted once, in the signed-in layout.
 */
export function useSyncEngine(userId: string | null | undefined): void {
  useEffect(() => {
    if (!userId) return undefined;
    outbox.attach(userId);
    const stopReconnect = onReconnect(() => void outbox.retry());
    const appState = AppState.addEventListener('change', (next) => {
      if (next !== 'active') return;
      if (isReachable()) void outbox.retry();
      else void checkConnection();
    });
    return () => {
      stopReconnect();
      appState.remove();
      outbox.detach();
    };
  }, [userId]);
}
