/**
 * Offline-first saving and sync. See docs/ARCHITECTURE.md, "Saving".
 */
export { classifyFailure, backoffDelay, PARK_AFTER_ATTEMPTS, PARKED_RETRY_MS } from './classify';
export { checkConnection, isReachable, useSyncStatus, type SyncStatus } from './connection';
export { discardQueueOnSignOut, outbox, retrySync, setSyncOwnerResolver, showSyncError, SYNC_MESSAGES, useSyncEngine } from './engine';
export type { EnqueueResult } from './outbox';
export { LOCAL_ID_PREFIX } from './outbox';
export { defineOfflineMutation } from './registry';
export type {
  ConflictResolution,
  ConnectionState,
  MutationContext,
  OfflineMutationDefinition,
  OptimisticUpdate,
  OutboxRequest,
  QueuedMutation,
  SentWrite,
  WriteMethod,
} from './types';
export { useOfflineMutation, type ConfirmToast, type MutateOptions, type OfflineMutation } from './useOfflineMutation';
export { usePendingWrites } from './usePendingWrites';
