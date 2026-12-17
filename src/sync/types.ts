import type { QueryClient, QueryKey } from '@tanstack/react-query';
import type { ApiError } from '@/api/errors';

export type WriteMethod = 'POST' | 'PUT' | 'PATCH' | 'DELETE';

/** One HTTP write, as sent to the API (path without the /v1 prefix). */
export interface OutboxRequest {
  method: WriteMethod;
  path: string;
  body?: unknown;
}

/** A write waiting on the device to be sent. Persisted as JSON. */
export interface QueuedMutation extends OutboxRequest {
  /** Local id of the entry. */
  id: string;
  /** Who made it (the signed-in user's id at enqueue, or null when no one was). Only that account ever sends it. */
  ownerId: string | null;
  /** The definition's `key`, which finds its optimistic updater and conflict handler. */
  kind: string;
  /** Sent as the Idempotency-Key header, the same on every retry of this entry. */
  idempotencyKey: string;
  /** The variables the write was made from, so its optimistic change can be re-applied after a refetch or restart. */
  vars: unknown;
  /** The local id handed to the definition (MutationContext.clientId). */
  clientId: string;
  /** This write creates something: `clientId` stands in for the server's id until it answers. */
  creates?: boolean;
  /** Already replaced once by the conflict handler; a second refusal drops it. */
  replaced?: boolean;
  /**
   * Handed to `send` at least once, so the server may have it even if no
   * answer came back. Set (and saved) before the first send. An Undo can only
   * cancel a create that was never sent.
   */
  sentOnce?: boolean;
  /**
   * Failed `PARK_AFTER_ATTEMPTS` times without a network error. Kept (never
   * deleted), skipped with everything that depends on it, counted in
   * `useSyncStatus().needsAttention`, and tried again with fresh attempts on
   * attach, reconnect, foreground, `retrySync()` and every `PARKED_RETRY_MS`.
   */
  parked?: boolean;
  /**
   * The definition's `touchesIds(vars)` at enqueue: other resources' ids this
   * write uses or changes. Ordering only (see `dependsOn` in outbox.ts); local
   * ids in it are swapped for the server's like the path and body.
   */
  touches?: string[];
  /** The definition's `orderGroup`: writes in one group are never reordered among themselves. */
  group?: string;
  /** Query keys to refresh from the server once the queue has drained (success or rollback). */
  invalidate: QueryKey[];
  createdAt: number;
  /** Tries that got an answer other than success (5xx, 429 …); reaching PARK_AFTER_ATTEMPTS parks the entry. */
  attempts: number;
  /** When the next try may run (ms epoch); 0 for now. */
  nextAttemptAt: number;
  lastError: { status: number; code: string; message: string } | null;
}

/**
 * online: the server answered lately and nothing is stuck.
 * offline: the last request couldn't reach the server; a light /health ping runs until it can.
 * syncing: queued writes are being sent.
 * error: the server refused or failed the last try; entries are kept and retried with backoff.
 */
export type ConnectionState = 'online' | 'offline' | 'syncing' | 'error';

/** What to do with a failed write. */
export type FailureClass =
  /** The failure means the write already took effect (a DELETE answered 404 or 410): count it as sent. */
  | 'done'
  /** Couldn't reach the server: wait for the connection to come back. */
  | 'offline'
  /** Server trouble or a limit (5xx, 408, 429, a retry still running): try again later with backoff. */
  | 'later'
  /** The server refused this write (other 4xx): give the conflict handler a chance, else drop and roll back. */
  | 'rejected';

export interface MutationContext {
  /** A local id for anything this write creates, e.g. `local-3f…`. Use it as the row's id in the cache. */
  clientId: string;
}

/**
 * Updates one cached query optimistically. Must be pure and idempotent
 * (applying it twice gives the same result as once: replace by a natural key
 * or by id rather than append), because it is re-applied after every refetch
 * until the write is sent, the write in flight included, and a refetch may
 * already hold the server's copy. When a create lands after such a refetch,
 * it is laid over the server's data once more with `ctx.clientId` set to the
 * server's id, so an updater that replaces by id shows it once.
 */
export interface OptimisticUpdate<TVars> {
  queryKey: (vars: TVars) => QueryKey;
  update: (old: unknown, vars: TVars, ctx: MutationContext) => unknown;
  /**
   * How the write shows once the server has answered with `data`, for a
   * query with no data of its own yet that a screen lays this device's writes
   * over (`usePendingWrites`, until the query loads). Pure, like `update`.
   * `ctx.clientId` is the server's id for a create. Without it, `update` is
   * laid with that id, except for an `existing` answer (ConflictResolution),
   * which then doesn't show: the write's own values aren't the item's.
   */
  settled?: (old: unknown, data: unknown, vars: TVars, ctx: MutationContext & { existing: boolean }) => unknown;
}

/**
 * Result of a conflict handler:
 * - a request to send instead (e.g. a PUT for a 409 PRAYER_ALREADY_LOGGED);
 * - `{ resolved: true, data }` when the server already has what we wanted.
 *   For a create, `data` must be the server's row (with its `id`), so later
 *   writes that use the local id are sent to the real one;
 * - `{ resolved: true, data, existing: true }` for a create when the server
 *   already had an item this write didn't make, and it is kept as it is (e.g.
 *   a prayer logged elsewhere, tapped here before the day's logs were known).
 *   Later writes still go to its id, but a DELETE of the create's local id
 *   (its Undo) is dropped, queued or made later: the write changed nothing,
 *   so there is nothing of its own to undo, and that item isn't its to delete.
 *   Any DELETE whose path contains the local id is dropped, not only a DELETE
 *   of the item itself (a path under it too, e.g. a child of it);
 * - `{ resolved: true, data, existing: true, dropEdits: true }`: the same, and
 *   every other write whose path contains the create's local id is dropped
 *   too, queued or made later (edits and status changes made before it was
 *   sent, and their Undos): they were made over what this device guessed the
 *   item held, and would overwrite the item kept on the server. Writes that
 *   only refer to it (in a body or `touchesIds`) still go to its id, and a
 *   write to its server id (made once the screen shows the server's item)
 *   goes as usual;
 * - `'resolved'`: the same without data. Writes queued after a create that
 *   refer to its local id can't be sent then, so they are dropped and rolled back;
 * - nothing, to drop the write and roll back.
 *
 * A handler that throws keeps the write: a network error waits for the
 * connection, anything else retries with backoff (and is parked after
 * repeated failures); only an ApiError that is itself a refusal (4xx) drops it.
 */
export type ConflictResolution =
  | OutboxRequest
  | 'resolved'
  | { resolved: true; data?: unknown; existing?: boolean; dropEdits?: boolean }
  | null
  | undefined
  | void;

export interface OfflineMutationDefinition<TVars, TData = unknown> {
  /** Stable, unique name, e.g. `prayers.log`. Persisted with each entry: don't rename once shipped. */
  key: string;
  /** The HTTP write for these variables. Return `clientId: ctx.clientId` when it creates something. */
  request: (vars: TVars, ctx: MutationContext) => OutboxRequest & { clientId?: string };
  /** Cache changes to make straight away (and to keep while the write is pending). */
  optimistic?: OptimisticUpdate<TVars>[];
  /** Queries to refresh from the server after the write is sent or rolled back. */
  invalidate?: (vars: TVars) => QueryKey[];
  /**
   * Ordering. The queue keeps a later write behind an earlier one that is held
   * (backing off or parked) when they share a path (one is the other or under
   * it), when the later one uses what the earlier one creates, when an id in
   * one's path appears in the other's path or body (any path segment with a
   * digit in it counts as an id), when they declare a shared id here, or when
   * they share an `orderGroup`. Writes to different, unrelated paths are
   * otherwise **not** ordered: one that fails doesn't hold back the others.
   *
   * `touchesIds` names other resources this write uses or changes that its
   * path and body don't already show, e.g. the id of a parent whose totals it
   * changes, or a key both writes agree on. Must be a pure function of `vars`.
   */
  touchesIds?: (vars: TVars) => readonly string[];
  /**
   * Definitions that write the same data through different endpoints (e.g.
   * `PUT /users/onboarding` and `PUT /users/profile`) share a group name, so
   * their writes stay in the order they were made. Persisted with each entry.
   */
  orderGroup?: string;
  /**
   * Called when the server refuses the write with a 4xx (other than 408/429,
   * and other than 404/410 on a DELETE, which counts as done). May call the API.
   */
  onConflict?: (error: ApiError, ctx: { request: OutboxRequest; vars: TVars }) => ConflictResolution | Promise<ConflictResolution>;
  /**
   * Called with the server's answer once the write is sent. `existing` is true
   * when the conflict handler resolved a create to an item already on the
   * server (`{ resolved: true, data, existing: true }`): `data` is that item.
   */
  onSuccess?: (data: TData, vars: TVars, ctx: MutationContext & { queryClient: QueryClient; existing: boolean }) => void;
}

/** A write the server has answered: `data` is its answer, `existing` as in ConflictResolution. */
export interface SentWrite {
  entry: QueuedMutation;
  data: unknown;
  existing: boolean;
}

/** Events the outbox reports, for toasts and the sync status. */
export type OutboxEvent =
  /** `existing`: a create resolved to an item already on the server (ConflictResolution); `data` is that item. */
  | { type: 'sent'; entry: QueuedMutation; data: unknown; existing: boolean }
  | { type: 'rejected'; entry: QueuedMutation; error: ApiError }
  | { type: 'failed'; entry: QueuedMutation; error: ApiError; retryAt: number }
  /** Failed too often: kept, skipped until the next unpark (reconnect, foreground, Retry, the slow retry). */
  | { type: 'parked'; entry: QueuedMutation; error: ApiError }
  | { type: 'syncing' }
  | { type: 'offline' }
  /** Nothing left that can be sent now (parked or waiting entries may remain). */
  | { type: 'drained' }
  /** The queue was cleared (sign-out) or handed to another account: forget its status. */
  | { type: 'reset' }
  /** `pending` counts every entry, `parked` those that need attention. */
  | { type: 'changed'; pending: number; parked: number };
