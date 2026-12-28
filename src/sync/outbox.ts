import { hashKey, partialMatchKey, type QueryClient, type QueryKey } from '@tanstack/react-query';
import { isAxiosError } from 'axios';
import { ApiError, isApiError, toApiError } from '@/api/errors';
import type { KeyValueStorage } from '@/services/kv-storage';
import { uuid } from '@/utils/uuid';
import { ASKED_WAIT_MAX_MS, backoffDelay, classifyFailure, holdsWholeQueue, PARK_AFTER_ATTEMPTS, PARKED_RETRY_MS } from './classify';
import { getDefinition, onDefinitionAdded } from './registry';
import type { OfflineMutationDefinition, OutboxEvent, OutboxRequest, QueuedMutation, SentWrite } from './types';

const STORAGE_KEY = 'outbox.v1';
/** Local ids already swapped for server ids; kept so a late Undo can still find the real id. */
const ID_MAP_LIMIT = 200;
export const LOCAL_ID_PREFIX = 'local-';

interface Persisted {
  ownerId: string | null;
  entries: QueuedMutation[];
  idMap: Record<string, string>;
  /**
   * Local ids of creates that turned out to be an item already on the server
   * (`existing` resolutions), with that item's id. A DELETE of such a local id
   * (an Undo of a create that made nothing) is dropped.
   */
  existingIds: Record<string, string>;
  /**
   * Of `existingIds`, the local ids resolved with `dropEdits`: every write to
   * such a local id (its path holds it), not only a DELETE, is dropped.
   */
  existingEditsDropped: Record<string, true>;
  lastSyncedAt: number | null;
  /**
   * Nothing is sent before this time (ms epoch; 0 for no hold): the server
   * asked the client to wait, with a 429 or a Retry-After (see
   * classify.ts). A retry (foreground, reconnect, the toast's Retry) doesn't
   * skip it. Saved, so a restart keeps the wait too.
   */
  heldUntil: number;
  /**
   * Nothing is sent before this time either (0 for none): a 503 without a
   * Retry-After, waited out with the usual backoff. The server named no time,
   * so a retry (foreground, reconnect, Retry, app start) ends it and tries
   * the first write again.
   */
  outageUntil: number;
}

export interface OutboxDeps {
  storage: KeyValueStorage;
  queryClient: QueryClient;
  /**
   * Sends one write with its Idempotency-Key; resolves with the unwrapped
   * `data`. `signal` aborts when the queue is cleared (sign-out).
   */
  send: (request: OutboxRequest & { idempotencyKey: string; signal?: AbortSignal }) => Promise<unknown>;
  /** False while the connection is known to be down, so new writes wait for it instead of timing out. */
  canSend?: () => boolean;
  /**
   * Who is signed in now, stamped on each write as it is made. `undefined`
   * when unknown (no resolver), in which case the attached account is used.
   */
  currentOwner?: () => string | null | undefined;
  now?: () => number;
  random?: () => number;
  setTimer?: (fn: () => void, ms: number) => unknown;
  clearTimer?: (handle: unknown) => void;
}

export interface EnqueueResult {
  /** null when the write cancelled a pending one instead (an Undo of a create that was never sent). */
  entryId: string | null;
  clientId: string;
  /**
   * The request's method. A DELETE that cancelled a create never sent has no
   * entry to look at, so callers read what kind of write it was from here.
   */
  method: OutboxRequest['method'];
}

interface Waiter {
  resolve: (data: unknown) => void;
  reject: (error: unknown) => void;
}

/** What a conflict handler's answer means for the entry. */
type ConflictOutcome =
  | { type: 'replace'; request: OutboxRequest }
  | { type: 'resolved'; data: unknown; existing: boolean; dropEdits: boolean }
  | { type: 'drop' }
  | { type: 'retry'; error: ApiError };

function replaceAll(value: string, from: string, to: string): string {
  return value.split(from).join(to);
}

/** Rewrites a JSON-able value, swapping every occurrence of `from` in its strings. */
function rewrite<T>(value: T, from: string, to: string): T {
  if (value === undefined) return value;
  const json = JSON.stringify(value);
  if (!json.includes(from)) return value;
  return JSON.parse(replaceAll(json, from, to)) as T;
}

function mentions(entry: QueuedMutation, id: string): boolean {
  return (
    entry.path.includes(id) ||
    (entry.body !== undefined && JSON.stringify(entry.body).includes(id)) ||
    !!entry.touches?.some((t) => t.includes(id))
  );
}

function pathOnly(path: string): string {
  const query = path.indexOf('?');
  return (query >= 0 ? path.slice(0, query) : path).replace(/\/+$/, '');
}

/** `path` is `base` or a path under it. */
function within(path: string, base: string): boolean {
  return path === base || path.startsWith(`${base}/`);
}

/**
 * Path segments that name a resource. The API's fixed words have no digits;
 * server ids and `local-…` ids do (a segment without one is never taken for
 * an id, so a definition whose ids might have none declares them with
 * `touchesIds`).
 */
function pathIds(path: string): string[] {
  return pathOnly(path)
    .split('/')
    .filter((segment) => /\d/.test(segment));
}

/** Every string (and integer) value in a JSON-able body, so an id field matches exactly, not inside prose. */
function collectValues(value: unknown, out: Set<string>): void {
  if (typeof value === 'string') out.add(value);
  else if (typeof value === 'number' && Number.isInteger(value)) out.add(String(value));
  else if (Array.isArray(value)) for (const item of value) collectValues(item, out);
  else if (value && typeof value === 'object') for (const item of Object.values(value)) collectValues(item, out);
}

/**
 * What a write is about, for ordering: `ids` are the resources it addresses
 * (ids in its path, the ids its definition declares, what it creates); `refs`
 * adds every value in its body, i.e. the resources it refers to.
 */
interface Footprint {
  ids: Set<string>;
  refs: Set<string>;
}

function footprint(entry: QueuedMutation): Footprint {
  const ids = new Set([...pathIds(entry.path), ...(entry.touches ?? [])]);
  if (entry.creates) ids.add(entry.clientId);
  const refs = new Set(ids);
  collectValues(entry.body, refs);
  return { ids, refs };
}

function overlaps(a: Set<string>, b: Set<string>): boolean {
  for (const value of a) if (b.has(value)) return true;
  return false;
}

/**
 * `entry` must wait for `before` (which is held). It does when:
 * - it uses what `before` creates;
 * - one path is the other or under it, whatever either method. So a later
 *   log to a collection never overtakes an earlier one held for that
 *   collection, nothing under it goes first either, and a write to a
 *   collection (which may conflict with an item and turn into a write to it)
 *   waits for a held write to one of its items;
 * - both definitions share an `orderGroup` (different endpoints, same data);
 * - an id one addresses (in its path, or declared with `touchesIds`) is one
 *   the other addresses or refers to in its body. So a log whose body has
 *   `fastingTypeId: srv-5` holds a later DELETE of
 *   `/customization/fasting-types/srv-5`, and the other way round.
 * Writes to different, unrelated paths are not ordered.
 */
function dependsOn(entry: QueuedMutation, before: QueuedMutation, fp: (e: QueuedMutation) => Footprint = footprint): boolean {
  if (before.creates && mentions(entry, before.clientId)) return true;
  if (entry.group !== undefined && entry.group === before.group) return true;
  const path = pathOnly(entry.path);
  const base = pathOnly(before.path);
  if (within(path, base) || within(base, path)) return true;
  const a = fp(before);
  const b = fp(entry);
  return overlaps(a.ids, b.refs) || overlaps(b.ids, a.refs);
}

/** The server may already have this write (it was handed to `send`, even if no answer came back). */
function mayHaveReachedServer(entry: QueuedMutation): boolean {
  return !!entry.sentOnce || entry.attempts > 0 || entry.lastError !== null;
}

/**
 * The offline-first write queue.
 *
 * Every create, update and delete is applied to the query cache straight
 * away, saved on the device, then sent in the order it was made, one at a
 * time. Each entry keeps one Idempotency-Key for every retry, so the server
 * replays a POST instead of saving it twice; PUT and PATCH repeat safely, and
 * a DELETE replayed after a lost answer (404/410) counts as done. Network
 * errors wait for the connection; 5xx, 408, 429 and 401 retry with backoff
 * and, after PARK_AFTER_ATTEMPTS, the entry is parked: kept and tried again
 * with fresh attempts on `attach`, on `retry({ parked: true })` (reconnect,
 * foreground, the toast's Retry) and every PARKED_RETRY_MS while attached.
 * A 429, a 503 or a Retry-After holds the whole queue (`heldUntil`,
 * `outageUntil`). Otherwise, while an entry backs off or is parked, only the writes that depend on it
 * (see `dependsOn`: the same path or one under it, what it creates, a shared
 * id or `orderGroup`) wait; the rest of the queue goes on. Any other 4xx goes to the
 * definition's conflict handler, else the entry is dropped and its queries
 * refreshed (rolled back).
 *
 * An entry is only sent once its definition is registered (see
 * definitions.ts), and only for the account that made it.
 *
 * While entries are pending, their optimistic changes are re-applied to any
 * query the server refreshes, so a refetch never hides a write that hasn't
 * been sent yet. Queries are invalidated once the queue drains, or, while
 * other writes back off, as soon as no pending write touches them.
 */
export class Outbox {
  private readonly deps: Required<OutboxDeps>;
  private state: Persisted;
  private ownerId: string | null = null;
  private flushing: Promise<void> | null = null;
  /** True while a pass runs; cleared synchronously when it ends, so a write queued just after starts a new pass. */
  private running = false;
  /** Bumped by clear(): a pass from an older generation stops and forgets what it was doing. */
  private generation = 0;
  private inFlightId: string | null = null;
  private inFlightAbort: AbortController | null = null;
  /**
   * Queries refetched while the write in flight was out, with the server's
   * data as it came back. A create that then succeeds is laid over them again
   * under the server's id, so an updater keyed by id replaces the server's
   * copy rather than showing it twice.
   */
  private refetchedWhileInFlight = new Map<string, { queryKey: QueryKey; base: unknown }>();
  private timer: unknown = null;
  /** The slow retry of parked entries (PARKED_RETRY_MS). */
  private parkedTimer: unknown = null;
  private pendingInvalidate = new Map<string, QueryKey>();
  private listeners = new Set<(event: OutboxEvent) => void>();
  private waiters = new Map<string, Waiter[]>();
  private unsubscribeCache: (() => void) | null = null;
  private unsubscribeRegistry: (() => void) | null = null;
  private warnedKinds = new Set<string>();

  constructor(deps: OutboxDeps) {
    this.deps = {
      canSend: () => true,
      now: () => Date.now(),
      random: () => Math.random(),
      setTimer: (fn, ms) => setTimeout(fn, ms),
      clearTimer: (handle) => clearTimeout(handle as ReturnType<typeof setTimeout>),
      ...deps,
      currentOwner: deps.currentOwner ?? (() => undefined),
    };
    this.state = this.load();
    this.unsubscribeCache = this.deps.queryClient.getQueryCache().subscribe((event) => {
      if (event.type !== 'updated' || event.action.type !== 'success' || event.action.manual) return;
      this.reapply(event.query.queryKey, event.query.queryHash);
    });
    // Entries waiting for their definition go as soon as it registers
    this.unsubscribeRegistry = onDefinitionAdded((key) => {
      if (this.ownerId && this.state.entries.some((e) => e.kind === key)) void this.flush();
    });
  }

  // -------------------------------------------------------------------------
  // Reading
  // -------------------------------------------------------------------------

  get entries(): readonly QueuedMutation[] {
    return this.state.entries;
  }

  get pendingCount(): number {
    return this.state.entries.length;
  }

  /** Entries parked after repeated failures: kept, and tried again on attach, `retry({ parked: true })` or the slow retry. */
  get parkedCount(): number {
    return this.state.entries.filter((e) => e.parked).length;
  }

  get lastSyncedAt(): number | null {
    return this.state.lastSyncedAt;
  }

  /**
   * `base` with every pending write laid over it, in order, as a refetch of
   * `queryKey` would show it. For a query with no data yet (offline on a cold
   * start, a load that failed), so a screen can still show what was saved on
   * this device. `sent`: writes already answered (the `sent` events the
   * caller kept, in order), laid first, as the server answered them
   * (OptimisticUpdate.settled), since a query with no data has nowhere else
   * to show them until it loads.
   */
  pendingOver<T>(queryKey: QueryKey, base: T, sent: readonly SentWrite[] = []): T {
    const hash = hashKey(queryKey);
    let out: unknown = base;
    for (const write of sent) out = this.layAnswer(out, hash, write);
    if (this.state.entries.length) out = this.layOver(out, hash, this.state.entries);
    return out as T;
  }

  /** The write shows in `queryKey` (one of its optimistic updates is for it). */
  shows(entry: QueuedMutation, queryKey: QueryKey): boolean {
    return this.touches(entry, hashKey(queryKey));
  }

  /**
   * The server's id for a local id whose create was sent (any other id comes
   * back as it is). For ids a screen holds in its own state, which the outbox
   * can't swap the way it swaps the cache and queued writes: a form opened
   * with an item just added, or a route param. Remembers the latest
   * ID_MAP_LIMIT creates.
   */
  serverIdOf(id: string): string {
    return this.state.idMap[id] ?? id;
  }

  subscribe(listener: (event: OutboxEvent) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  /** Resolves with the server's answer once the entry is sent; rejects if it is dropped or cleared. */
  waitFor(entryId: string): Promise<unknown> {
    if (!this.state.entries.some((e) => e.id === entryId)) return Promise.reject(new Error('Not queued'));
    return new Promise((resolve, reject) => {
      const list = this.waiters.get(entryId) ?? [];
      list.push({ resolve, reject });
      this.waiters.set(entryId, list);
    });
  }

  // -------------------------------------------------------------------------
  // Owner (the signed-in person)
  // -------------------------------------------------------------------------

  /**
   * Starts sending for this person. Entries made by someone else (a session
   * that ended at launch, then a different sign-in), or while no one was
   * signed in, are discarded: they must never be sent under another account.
   * Entries this person made before attaching (e.g. during onboarding) stay.
   * Parked entries get a fresh set of attempts (app start, sign-in).
   */
  attach(ownerId: string): void {
    if (this.state.ownerId !== null && this.state.ownerId !== ownerId) {
      // The last account's id map and sync time aren't this one's
      this.state.idMap = {};
      this.state.existingIds = {};
      this.state.existingEditsDropped = {};
      this.state.lastSyncedAt = null;
      this.state.heldUntil = 0;
      this.state.outageUntil = 0;
      this.emit({ type: 'reset' });
    }
    const foreign = this.state.entries.filter((e) => e.ownerId !== ownerId);
    if (foreign.length) {
      if (__DEV__) console.warn(`[sync] discarding ${foreign.length} writes not made by this account`);
      this.state.entries = this.state.entries.filter((e) => !foreign.includes(e));
      for (const e of foreign) this.settle(e.id, new Error('Cleared'));
    }
    this.ownerId = ownerId;
    this.state.ownerId = ownerId;
    this.state.outageUntil = 0;
    this.clampWaits();
    this.unpark();
    this.persist();
    this.emitChanged();
    void this.flush();
  }

  /**
   * Saved waits are device clock times. If the clock moved back since they
   * were set (a phone that ran fast, a time zone fix), a short wait would
   * read as days; no wait is ever longer than ASKED_WAIT_MAX_MS from now.
   */
  private clampWaits(): void {
    const latest = this.deps.now() + ASKED_WAIT_MAX_MS;
    this.state.heldUntil = Math.min(this.state.heldUntil, latest);
    for (const e of this.state.entries) {
      if (e.nextAttemptAt > latest) e.nextAttemptAt = latest;
    }
  }

  /** Stops sending (entries stay on the device). */
  detach(): void {
    this.ownerId = null;
    this.cancelTimer();
    this.cancelParkedRetry();
  }

  /**
   * Sign-out: one last bounded attempt to send what's pending while the
   * session is still valid, then everything left is discarded. Resolves with
   * the number of writes that were discarded unsent.
   */
  async drainForSignOut(timeoutMs: number): Promise<number> {
    if (this.ownerId && this.state.entries.length && this.deps.canSend()) {
      // The writes are lost otherwise: one try even while the server asked to wait (an answer
      // that asks again holds the rest, so this costs one request)
      this.state.heldUntil = 0;
      this.state.outageUntil = 0;
      let timeout: unknown = null;
      await Promise.race([
        this.retry({ parked: true }),
        new Promise<void>((resolve) => {
          timeout = this.deps.setTimer(resolve, timeoutMs);
        }),
      ]);
      this.deps.clearTimer(timeout);
    }
    const left = this.state.entries.length;
    if (left && __DEV__) console.warn(`[sync] sign-out discarded ${left} unsent writes`);
    this.clear();
    return left;
  }

  /**
   * Forgets every entry and the owner. A pass still waiting on a request
   * (e.g. one held by the "sign in again" sheet) is abandoned and its request
   * aborted, so the next sign-in starts a fresh pass.
   */
  clear(): void {
    this.generation += 1;
    this.inFlightAbort?.abort();
    this.inFlightAbort = null;
    this.inFlightId = null;
    this.running = false;
    this.flushing = null;
    this.refetchedWhileInFlight.clear();
    this.detach();
    this.reset();
    this.state.ownerId = null;
    this.deps.storage.clear();
    this.persist();
  }

  private reset(): void {
    const dropped = this.state.entries;
    this.state = {
      ownerId: this.state.ownerId,
      entries: [],
      idMap: {},
      existingIds: {},
      existingEditsDropped: {},
      lastSyncedAt: null,
      heldUntil: 0,
      outageUntil: 0,
    };
    this.pendingInvalidate.clear();
    for (const entry of dropped) this.settle(entry.id, new Error('Cleared'));
    this.emit({ type: 'reset' });
    this.emitChanged();
  }

  // -------------------------------------------------------------------------
  // Writing
  // -------------------------------------------------------------------------

  enqueue<TVars, TData>(definition: OfflineMutationDefinition<TVars, TData>, vars: TVars): EnqueueResult {
    const clientId = `${LOCAL_ID_PREFIX}${uuid()}`;
    const ctx = { clientId };
    const mapped = this.mapIds(vars);
    const { clientId: createdId, ...request } = definition.request(mapped, ctx);
    const req = this.mapIds(request);
    const touches = (definition.touchesIds?.(mapped) ?? []).map(String);
    // Everything that may throw (a definition's bug) runs before the cache changes, so a throw leaves nothing applied
    const invalidate = definition.invalidate?.(mapped) ?? [];

    // Undo of a create that turned out to be an item already on the server: it made nothing,
    // so there is nothing to undo, and that item isn't this write's to delete (with `dropEdits`,
    // any write to that create's local id: an edit made over a guess of what the item held).
    // Nothing is queued or changed in the cache; its queries are refreshed so they show the server's item.
    if (this.writesToExisting(req.method, definition.request(vars, ctx).path)) {
      this.addInvalidations(invalidate);
      if (!this.state.entries.length) this.finishDrain();
      return { entryId: null, clientId, method: req.method };
    }

    // Never throws: an updater that does is skipped (see applyOptimistic)
    this.applyOptimistic(definition, mapped, ctx);

    // Undo of something never sent: cancel it (and anything that refers to it) rather than create then delete.
    // A create that was handed to `send` may be on the server already (lost answer, 5xx, retry in progress),
    // so it can't be cancelled: the DELETE is queued behind it and gets the server's id when the create lands.
    if (req.method === 'DELETE') {
      const created = this.state.entries.find(
        (e) => e.creates && e.id !== this.inFlightId && !mayHaveReachedServer(e) && req.path.includes(e.clientId)
      );
      if (created) {
        const cancelled = this.state.entries.filter(
          (e) => e.id !== this.inFlightId && (e === created || mentions(e, created.clientId))
        );
        this.state.entries = this.state.entries.filter((e) => !cancelled.includes(e));
        for (const e of cancelled) {
          this.addInvalidations(e.invalidate);
          this.settle(e.id, new Error('Cancelled'));
        }
        this.addInvalidations(invalidate);
        this.persist();
        this.emitChanged();
        if (!this.state.entries.length) this.finishDrain();
        return { entryId: null, clientId, method: req.method };
      }
    }

    const owner = this.deps.currentOwner();
    const entry: QueuedMutation = {
      id: uuid(),
      ownerId: owner === undefined ? (this.ownerId ?? this.state.ownerId) : owner,
      kind: definition.key,
      method: req.method,
      path: req.path,
      body: req.body,
      idempotencyKey: uuid(),
      vars: mapped,
      clientId,
      creates: createdId ? true : undefined,
      touches: touches.length ? touches : undefined,
      group: definition.orderGroup,
      invalidate,
      createdAt: this.deps.now(),
      attempts: 0,
      nextAttemptAt: 0,
      lastError: null,
    };
    this.state.entries.push(entry);
    this.persist();
    this.emitChanged();
    if (this.deps.canSend()) void this.flush();
    return { entryId: entry.id, clientId, method: req.method };
  }

  /**
   * Try every entry now, skipping each write's own backoff. With `parked:
   * true` (reconnect, foreground, the toast's Retry, the slow retry) parked
   * entries also get a fresh set of attempts. A 503's backoff
   * (`outageUntil`) ends too, but a wait the server asked for (429,
   * Retry-After: `heldUntil`) still holds the whole queue.
   */
  retry(options: { parked?: boolean } = {}): Promise<void> {
    let changed = options.parked ? this.unpark() : false;
    if (this.state.outageUntil > 0) {
      this.state.outageUntil = 0;
      changed = true;
    }
    for (const e of this.state.entries) {
      if (e.parked || e.nextAttemptAt <= 0) continue;
      e.nextAttemptAt = 0;
      changed = true;
    }
    if (changed) {
      this.persist();
      this.emitChanged();
    }
    return this.flush();
  }

  /** Gives every parked entry a fresh set of attempts. True when one was parked. */
  private unpark(): boolean {
    let changed = false;
    for (const e of this.state.entries) {
      if (!e.parked) continue;
      e.parked = false;
      e.attempts = 0;
      e.nextAttemptAt = 0;
      changed = true;
    }
    if (changed) this.cancelParkedRetry();
    return changed;
  }

  /** Sends what's due, in order. Single-flight: concurrent calls share one pass. */
  flush(): Promise<void> {
    if (!this.ownerId) return Promise.resolve();
    if (this.running && this.flushing) return this.flushing;
    this.running = true;
    this.flushing = this.run(this.generation);
    return this.flushing;
  }

  /**
   * The first entry that may be sent: not parked, not waiting out a backoff,
   * made by the attached account, its definition registered, and not waiting
   * on an earlier entry that is held for one of these reasons. So a write that
   * keeps failing holds back only what depends on it, never the whole queue.
   */
  private nextEntry(): QueuedMutation | undefined {
    const now = this.deps.now();
    if (this.holdEnds() > now) return undefined;
    const held: QueuedMutation[] = [];
    const footprints = new Map<QueuedMutation, Footprint>();
    const fp = (e: QueuedMutation): Footprint => {
      let found = footprints.get(e);
      if (!found) footprints.set(e, (found = footprint(e)));
      return found;
    };
    for (const e of this.state.entries) {
      const registered = !!getDefinition(e.kind);
      if (!registered && __DEV__ && !this.warnedKinds.has(e.kind)) {
        this.warnedKinds.add(e.kind);
        console.warn(`[sync] "${e.kind}" isn't registered; its writes wait (add its module to src/sync/definitions.ts)`);
      }
      const backingOff = e.nextAttemptAt > now;
      if (e.parked || backingOff || e.ownerId !== this.ownerId || !registered || held.some((h) => dependsOn(e, h, fp))) {
        held.push(e);
        continue;
      }
      return e;
    }
    return undefined;
  }

  /**
   * When the first of this account's entries waiting out a backoff (its own,
   * or the whole queue's hold) is due, or null when none is.
   */
  private earliestRetry(): number | null {
    const now = this.deps.now();
    let earliest: number | null = null;
    for (const e of this.state.entries) {
      if (e.parked || e.ownerId !== this.ownerId) continue;
      const at = Math.max(e.nextAttemptAt, this.holdEnds());
      if (at <= now) continue;
      if (earliest === null || at < earliest) earliest = at;
    }
    return earliest;
  }

  /** When the whole queue's hold ends (see `heldUntil`, `outageUntil`); in the past when there is none. */
  private holdEnds(): number {
    const ends = Math.max(this.state.heldUntil, this.state.outageUntil);
    // Times are device clock times: if the clock moved back since the hold was
    // set, never wait longer than the longest hold could have been.
    return Math.min(ends, this.deps.now() + ASKED_WAIT_MAX_MS);
  }

  /** Wakes the queue when the first backoff ends. True when one is scheduled. */
  private scheduleEarliestRetry(): boolean {
    const at = this.earliestRetry();
    if (at === null) return false;
    this.schedule(at - this.deps.now());
    return true;
  }

  private async run(generation: number): Promise<void> {
    // `finally` runs in the same tick as the pass's last step, so a write
    // queued straight after starts a new pass instead of joining one that has ended
    const current = () => generation === this.generation;
    try {
      this.cancelTimer();
      let announced = false;
      while (this.ownerId && current()) {
        const entry = this.nextEntry();
        if (!entry) {
          // Nothing can go now: wake for the first backoff, or the queue has drained (parked writes aside).
          // While something backs off, refresh what the writes that got through changed, unless a pending write touches it too
          if (this.scheduleEarliestRetry()) this.invalidateUntouched();
          else this.finishDrain();
          return;
        }
        if (!announced) {
          announced = true;
          this.emit({ type: 'syncing' });
        }

        // From here on the server may have it, whatever answer comes back
        if (!entry.sentOnce) {
          entry.sentOnce = true;
          this.persist();
        }
        this.inFlightId = entry.id;
        const abort = new AbortController();
        this.inFlightAbort = abort;
        let data: unknown;
        let error: ApiError | null = null;
        try {
          data = await this.deps.send({
            method: entry.method,
            path: entry.path,
            body: entry.body,
            idempotencyKey: entry.idempotencyKey,
            signal: abort.signal,
          });
        } catch (e) {
          error = toApiError(e);
        }
        // Cleared meanwhile (sign-out): forget the answer
        if (!current()) return;
        this.inFlightId = null;
        this.inFlightAbort = null;
        const refetched = [...this.refetchedWhileInFlight.values()];
        this.refetchedWhileInFlight.clear();

        if (!this.state.entries.includes(entry)) continue;

        if (!error) {
          this.complete(entry, data, refetched);
          continue;
        }

        entry.lastError = { status: error.status, code: String(error.code), message: error.message };
        const kind = classifyFailure(error, entry.method);

        if (kind === 'done') {
          this.complete(entry, undefined);
          continue;
        }

        // Still pending: a refetch while it was out already laid it back, in order with the writes after it

        if (kind === 'offline') {
          this.goOffline();
          return;
        }

        if (kind === 'later') {
          this.retryLater(entry, error);
          continue;
        }

        // Rejected: let the definition turn it into something that works
        const outcome: ConflictOutcome = entry.replaced ? { type: 'drop' } : await this.resolveConflict(entry, error);
        if (!current()) return;
        if (!this.state.entries.includes(entry)) continue;
        switch (outcome.type) {
          case 'resolved':
            this.complete(entry, outcome.data, [], outcome.existing, outcome.dropEdits);
            continue;
          case 'replace':
            entry.method = outcome.request.method;
            entry.path = outcome.request.path;
            entry.body = outcome.request.body;
            // A different request needs a different key (the server refuses a reused key with 422)
            entry.idempotencyKey = uuid();
            entry.replaced = true;
            entry.attempts = 0;
            entry.nextAttemptAt = 0;
            this.persist();
            continue;
          case 'retry': {
            // The handler couldn't decide (e.g. its own request failed): keep the write and try again
            const retryKind = classifyFailure(outcome.error);
            if (retryKind === 'offline') {
              this.goOffline();
              return;
            }
            this.retryLater(entry, outcome.error);
            continue;
          }
          case 'drop':
            this.drop(entry, error);
        }
      }
    } finally {
      if (current()) this.running = false;
    }
  }

  /**
   * No answer: the connection is down. The pass stops and the reconnect
   * retries; a backoff already running still wakes the queue, in case the
   * connection comes back without a reconnect being noticed.
   */
  private goOffline(): void {
    this.persist();
    this.scheduleEarliestRetry();
    this.emit({ type: 'offline' });
  }

  /**
   * A try that got an answer but no success: back off, or park the entry once
   * it has failed PARK_AFTER_ATTEMPTS times. Either way the pass goes on with
   * the entries that don't depend on it (nextEntry holds them), and wakes
   * again when the first backoff ends. A 429, a 503 or an answer with a
   * Retry-After holds the whole queue for that backoff instead, parked or
   * not: the trouble is the server's (or this client's), not the write's, so
   * an outage costs the same few requests however long the queue is.
   */
  private retryLater(entry: QueuedMutation, error: ApiError): void {
    entry.attempts += 1;
    const delay = backoffDelay(entry.attempts, error, this.deps.random);
    const hold = holdsWholeQueue(error);
    const until = this.deps.now() + delay;
    if (hold === 'asked') this.state.heldUntil = Math.max(this.state.heldUntil, until);
    else if (hold === 'outage') this.state.outageUntil = Math.max(this.state.outageUntil, until);
    if (entry.attempts >= PARK_AFTER_ATTEMPTS) {
      entry.parked = true;
      entry.nextAttemptAt = 0;
      this.persist();
      if (__DEV__) console.warn(`[sync] parked "${entry.kind}" after ${entry.attempts} failed tries`, error);
      this.scheduleParkedRetry();
      this.emit({ type: 'parked', entry, error });
      this.emitChanged();
      return;
    }
    // The same instant as the hold, so this write goes first when it ends.
    entry.nextAttemptAt = until;
    this.persist();
    this.emit({ type: 'failed', entry, error, retryAt: entry.nextAttemptAt });
  }

  private async resolveConflict(entry: QueuedMutation, error: ApiError): Promise<ConflictOutcome> {
    const definition = getDefinition(entry.kind);
    if (!definition?.onConflict) return { type: 'drop' };
    try {
      const result = await definition.onConflict(error, {
        request: { method: entry.method, path: entry.path, body: entry.body },
        vars: entry.vars,
      });
      if (!result) return { type: 'drop' };
      if (result === 'resolved') return { type: 'resolved', data: undefined, existing: false, dropEdits: false };
      if ('resolved' in result) {
        const existing = !!result.existing;
        return { type: 'resolved', data: result.data, existing, dropEdits: existing && !!result.dropEdits };
      }
      return { type: 'replace', request: result };
    } catch (e) {
      if (__DEV__) console.warn(`[sync] conflict handler for "${entry.kind}" failed`, e);
      // A refusal (4xx) from the handler's own request is an answer; anything else keeps the write
      const failure =
        isApiError(e) || isAxiosError(e)
          ? toApiError(e)
          : new ApiError(0, 'CONFLICT_HANDLER_FAILED', e instanceof Error ? e.message : String(e));
      return classifyFailure(failure) === 'rejected' ? { type: 'drop' } : { type: 'retry', error: failure };
    }
  }

  /**
   * `refetched`: queries the server refreshed while this write was in flight
   * (see refetchedWhileInFlight). `existing`: a create resolved to an item
   * already on the server, which it didn't make; `dropEdits`: writes to its
   * local id go nowhere, not only DELETEs (ConflictResolution).
   */
  private complete(
    entry: QueuedMutation,
    data: unknown,
    refetched: { queryKey: QueryKey; base: unknown }[] = [],
    existing = false,
    dropEdits = false
  ): void {
    const index = this.state.entries.indexOf(entry);
    this.state.entries = this.state.entries.filter((e) => e !== entry);
    this.state.lastSyncedAt = this.deps.now();
    if (entry.creates) {
      // Its Undo, queued behind it, would now delete an item this write never made: drop it
      // (with dropEdits, every write queued to it: edits made over a guess of what it held)
      if (existing) this.dropWritesTo(entry, dropEdits);
      const real = this.resolveId(entry, data);
      // A create with no server id to swap in: what refers to its local id can't be sent
      if (real === null) this.dropDependents(entry);
      else {
        if (existing) this.rememberExisting(entry.clientId, real, dropEdits);
        if (refetched.length) this.relay(refetched, { entry, index, clientId: real });
      }
    }
    this.addInvalidations(entry.invalidate);
    this.persist();
    const definition = getDefinition(entry.kind);
    try {
      definition?.onSuccess?.(data, entry.vars, { clientId: entry.clientId, queryClient: this.deps.queryClient, existing });
    } catch (e) {
      if (__DEV__) console.warn(`[sync] onSuccess for "${entry.kind}" failed`, e);
    }
    this.emit({ type: 'sent', entry, data, existing });
    this.emitChanged();
    this.settle(entry.id, null, data);
  }

  /**
   * A create resolved to an item already on the server: DELETEs queued by its
   * local id (its Undo, or Clear before it was sent) go nowhere; with
   * `dropEdits`, nor does any other write whose path holds it (edits, status
   * changes and their Undos). Any path that holds the local id counts, a path
   * under the item's included. Writes that only refer to it (in a body or
   * `touchesIds`) are kept and go to its id. Dropped writes count as done, and
   * their queries are refreshed so the server's item shows again.
   */
  private dropWritesTo(entry: QueuedMutation, all: boolean): void {
    const dropped = this.state.entries.filter((e) => (all || e.method === 'DELETE') && e.path.includes(entry.clientId));
    if (!dropped.length) return;
    this.state.entries = this.state.entries.filter((e) => !dropped.includes(e));
    for (const e of dropped) {
      this.addInvalidations(e.invalidate);
      this.settle(e.id, null);
    }
  }

  private rememberExisting(clientId: string, real: string, dropEdits: boolean): void {
    this.state.existingIds[clientId] = real;
    if (dropEdits) this.state.existingEditsDropped[clientId] = true;
    const keys = Object.keys(this.state.existingIds);
    for (const key of keys.slice(0, Math.max(0, keys.length - ID_MAP_LIMIT))) {
      delete this.state.existingIds[key];
      delete this.state.existingEditsDropped[key];
    }
  }

  /**
   * `path` (before local ids are swapped) holds the local id of a create that
   * resolved to an item it didn't make, and the write goes nowhere: a DELETE
   * (its Undo), or with `dropEdits` any write (see dropWritesTo).
   */
  private writesToExisting(method: OutboxRequest['method'], path: string): boolean {
    if (!path.includes(LOCAL_ID_PREFIX)) return false;
    return Object.keys(this.state.existingIds).some(
      (local) => path.includes(local) && (method === 'DELETE' || !!this.state.existingEditsDropped[local])
    );
  }

  /** Drops a refused write and everything that depends on what it would have created. */
  private drop(entry: QueuedMutation, error: ApiError): void {
    const dropped = [entry];
    if (entry.creates) dropped.push(...this.state.entries.filter((e) => e !== entry && mentions(e, entry.clientId)));
    this.discard(dropped, entry, error);
  }

  /** A create was sent but no server id came back: writes using its local id would go to a path that doesn't exist. */
  private dropDependents(entry: QueuedMutation): void {
    const dependents = this.state.entries.filter((e) => mentions(e, entry.clientId));
    if (!dependents.length) return;
    if (__DEV__) console.warn(`[sync] "${entry.kind}" gave no id; dropping ${dependents.length} writes that used its local id`);
    const head = dependents[0] as QueuedMutation;
    this.discard(dependents, head, new ApiError(0, 'NO_SERVER_ID', 'The server returned no id for a created item'));
  }

  /** Removes entries for good, rolls their queries back to the server's data and reports it once. */
  private discard(dropped: QueuedMutation[], entry: QueuedMutation, error: ApiError): void {
    this.state.entries = this.state.entries.filter((e) => !dropped.includes(e));
    this.persist();
    // Roll back now: the refetch drops this change, and writes still queued are laid back over it
    const keys = new Map<string, QueryKey>();
    for (const e of dropped) for (const key of e.invalidate) keys.set(hashKey(key), key);
    for (const queryKey of keys.values()) void this.deps.queryClient.invalidateQueries({ queryKey });
    for (const e of dropped) this.settle(e.id, error);
    this.emit({ type: 'rejected', entry, error });
    this.emitChanged();
  }

  /**
   * The server's id for something created offline: swap it into every later
   * entry and into the cached rows the create added, so an Undo (a DELETE
   * mapped to the real id) finds the row. Null when the answer has no id.
   */
  private resolveId(entry: QueuedMutation, data: unknown): string | null {
    const id = data && typeof data === 'object' ? (data as { id?: unknown }).id : undefined;
    if (typeof id !== 'string' && typeof id !== 'number') return null;
    const { clientId } = entry;
    const real = String(id);
    for (const e of this.state.entries) {
      e.path = replaceAll(e.path, clientId, real);
      e.body = rewrite(e.body, clientId, real);
      e.vars = rewrite(e.vars, clientId, real);
      if (e.touches) e.touches = e.touches.map((t) => replaceAll(t, clientId, real));
    }
    for (const update of getDefinition(entry.kind)?.optimistic ?? []) {
      try {
        const queryKey = update.queryKey(entry.vars);
        const old = this.deps.queryClient.getQueryData(queryKey);
        const next = rewrite(old, clientId, real);
        if (next !== old) this.deps.queryClient.setQueryData(queryKey, next);
      } catch (e) {
        if (__DEV__) console.warn(`[sync] query key for "${entry.kind}" failed`, e);
      }
    }
    this.state.idMap[clientId] = real;
    const keys = Object.keys(this.state.idMap);
    for (const key of keys.slice(0, Math.max(0, keys.length - ID_MAP_LIMIT))) delete this.state.idMap[key];
    return real;
  }

  /** Swaps local ids that already have a server id (e.g. Undo after the create was sent). */
  private mapIds<T>(value: T): T {
    let out = value;
    const json = value === undefined ? '' : JSON.stringify(value);
    if (!json.includes(LOCAL_ID_PREFIX)) return value;
    for (const [local, real] of Object.entries(this.state.idMap)) out = rewrite(out, local, real);
    return out;
  }

  /**
   * Refreshes the queries of writes that got through while others still back
   * off, so server-computed fields don't wait minutes for a write that keeps
   * failing (it may take ~4 minutes to park). A query that a pending write
   * still touches (its optimistic keys or its `invalidate` keys, either one a
   * prefix of the other) waits for the drain as before, so it is refreshed
   * once, with every write in it settled.
   */
  private invalidateUntouched(): void {
    if (!this.pendingInvalidate.size) return;
    const pendingKeys: QueryKey[] = [];
    for (const e of this.state.entries) {
      pendingKeys.push(...e.invalidate);
      for (const update of getDefinition(e.kind)?.optimistic ?? []) {
        try {
          pendingKeys.push(update.queryKey(e.vars));
        } catch {
          // A key that can't be worked out is skipped, as in layOver
        }
      }
    }
    const touched = (key: QueryKey) => pendingKeys.some((k) => partialMatchKey(k, key) || partialMatchKey(key, k));
    for (const [hash, queryKey] of [...this.pendingInvalidate]) {
      if (touched(queryKey)) continue;
      this.pendingInvalidate.delete(hash);
      void this.deps.queryClient.invalidateQueries({ queryKey });
    }
  }

  private finishDrain(): void {
    if (this.pendingInvalidate.size) {
      const keys = [...this.pendingInvalidate.values()];
      this.pendingInvalidate.clear();
      for (const queryKey of keys) void this.deps.queryClient.invalidateQueries({ queryKey });
    }
    this.emit({ type: 'drained' });
  }

  // -------------------------------------------------------------------------
  // Optimistic cache
  // -------------------------------------------------------------------------

  /**
   * Lays a new write over the cache. An updater (or `queryKey`) that throws
   * is skipped, with a warning in development, and the others still apply,
   * exactly as `layOver` does after a refetch: so `mutate` never throws for
   * it, the write is still queued (the cache never shows a change that won't
   * be sent), and what shows now is what every refetch will show until the
   * write is sent. Each query's new value is worked out before the cache is
   * touched, so a throw leaves that query as it was.
   */
  private applyOptimistic<TVars, TData>(
    definition: OfflineMutationDefinition<TVars, TData>,
    vars: TVars,
    ctx: { clientId: string }
  ): void {
    for (const update of definition.optimistic ?? []) {
      try {
        const queryKey = update.queryKey(vars);
        const current = this.deps.queryClient.getQueryData(queryKey);
        const next = update.update(current, vars, ctx);
        // A query still on its first load is left to finish: its answer gets the pending writes
        // laid over it (reapply). Cancelled, it would have no data until something refetched it.
        if (current !== undefined) void this.deps.queryClient.cancelQueries({ queryKey });
        this.deps.queryClient.setQueryData(queryKey, next);
      } catch (e) {
        if (__DEV__) console.warn(`[sync] optimistic update for "${definition.key}" failed`, e);
      }
    }
  }

  /**
   * A query came back from the server: lay the pending writes over it again,
   * in order, the write in flight included (until it answers, the server may
   * or may not have it). Updaters are idempotent (types.ts), so a refetch
   * that already holds the server's copy still shows the write once.
   */
  private reapply(queryKey: QueryKey, queryHash: string): void {
    if (!this.state.entries.length) return;
    const base = this.deps.queryClient.getQueryData(queryKey);
    const inFlight = this.state.entries.find((e) => e.id === this.inFlightId);
    if (inFlight?.creates && this.touches(inFlight, queryHash)) this.refetchedWhileInFlight.set(queryHash, { queryKey, base });
    const data = this.layOver(base, queryHash, this.state.entries);
    if (data !== base) this.deps.queryClient.setQueryData(queryKey, data);
  }

  /**
   * A create that was in flight while these queries were refetched has
   * landed: rebuild them from the server's data, with the create laid in its
   * place under the server's id and every write after it laid again in order.
   */
  private relay(
    refetched: { queryKey: QueryKey; base: unknown }[],
    done: { entry: QueuedMutation; index: number; clientId: string }
  ): void {
    const { entries } = this.state;
    const index = done.index < 0 ? entries.length : done.index;
    const order = [...entries.slice(0, index), done.entry, ...entries.slice(index)];
    for (const { queryKey, base } of refetched) {
      const data = this.layOver(base, hashKey(queryKey), order, done);
      if (data !== base) this.deps.queryClient.setQueryData(queryKey, data);
    }
  }

  private touches(entry: QueuedMutation, queryHash: string): boolean {
    return (getDefinition(entry.kind)?.optimistic ?? []).some((u) => {
      try {
        return hashKey(u.queryKey(entry.vars)) === queryHash;
      } catch {
        return false;
      }
    });
  }

  /**
   * Applies each entry's updater for this query to `data`, in order. An
   * updater that throws (they must be pure, but a section module may have a
   * bug) is skipped and the others still apply: this runs inside a cache
   * listener and while a create lands, where a throw would leave the queue's
   * work half done.
   */
  private layOver(
    data: unknown,
    queryHash: string,
    entries: readonly QueuedMutation[],
    override?: { entry: QueuedMutation; clientId: string }
  ): unknown {
    let out = data;
    for (const entry of entries) {
      const clientId = entry === override?.entry ? override.clientId : entry.clientId;
      for (const update of getDefinition(entry.kind)?.optimistic ?? []) {
        try {
          if (hashKey(update.queryKey(entry.vars)) !== queryHash) continue;
          out = update.update(out, entry.vars, { clientId });
        } catch (e) {
          if (__DEV__) console.warn(`[sync] optimistic update for "${entry.kind}" failed`, e);
        }
      }
    }
    return out;
  }

  /** Lays one answered write over `data`, as the server answered it (see pendingOver). */
  private layAnswer(data: unknown, queryHash: string, { entry, data: answer, existing }: SentWrite): unknown {
    const id = entry.creates && answer && typeof answer === 'object' ? (answer as { id?: unknown }).id : undefined;
    const clientId = typeof id === 'string' || typeof id === 'number' ? String(id) : entry.clientId;
    let out = data;
    for (const update of getDefinition(entry.kind)?.optimistic ?? []) {
      try {
        if (hashKey(update.queryKey(entry.vars)) !== queryHash) continue;
        if (update.settled) out = update.settled(out, answer, entry.vars, { clientId, existing });
        else if (!existing) out = update.update(out, entry.vars, { clientId });
      } catch (e) {
        if (__DEV__) console.warn(`[sync] optimistic update for "${entry.kind}" failed`, e);
      }
    }
    return out;
  }

  private addInvalidations(keys: QueryKey[]): void {
    for (const key of keys) this.pendingInvalidate.set(hashKey(key), key);
  }

  // -------------------------------------------------------------------------
  // Plumbing
  // -------------------------------------------------------------------------

  private schedule(ms: number): void {
    this.cancelTimer();
    this.timer = this.deps.setTimer(() => {
      this.timer = null;
      void this.flush();
    }, ms);
  }

  private cancelTimer(): void {
    if (this.timer !== null) this.deps.clearTimer(this.timer);
    this.timer = null;
  }

  /** While attached and something is parked, try parked entries again every PARKED_RETRY_MS. */
  private scheduleParkedRetry(): void {
    if (this.parkedTimer !== null || !this.ownerId) return;
    this.parkedTimer = this.deps.setTimer(() => {
      this.parkedTimer = null;
      if (!this.ownerId || !this.parkedCount) return;
      // Offline: the reconnect retries them; check again later meanwhile
      if (!this.deps.canSend()) this.scheduleParkedRetry();
      else void this.retry({ parked: true });
    }, PARKED_RETRY_MS);
  }

  private cancelParkedRetry(): void {
    if (this.parkedTimer !== null) this.deps.clearTimer(this.parkedTimer);
    this.parkedTimer = null;
  }

  private settle(entryId: string, error: unknown, data?: unknown): void {
    const list = this.waiters.get(entryId);
    if (!list) return;
    this.waiters.delete(entryId);
    for (const w of list) {
      if (error) w.reject(error);
      else w.resolve(data);
    }
  }

  private emitChanged(): void {
    this.emit({ type: 'changed', pending: this.state.entries.length, parked: this.parkedCount });
  }

  private emit(event: OutboxEvent): void {
    for (const listener of this.listeners) {
      try {
        listener(event);
      } catch (e) {
        if (__DEV__) console.warn('[sync] listener failed', e);
      }
    }
  }

  private load(): Persisted {
    const empty: Persisted = {
      ownerId: null,
      entries: [],
      idMap: {},
      existingIds: {},
      existingEditsDropped: {},
      lastSyncedAt: null,
      heldUntil: 0,
      outageUntil: 0,
    };
    const raw = this.deps.storage.getString(STORAGE_KEY);
    // Nothing in it, but what was sent for someone could still be in the file: it is written over at a start, for one that couldn't be before
    if (!raw) {
      this.deps.storage.clear();
      return empty;
    }
    try {
      const parsed = JSON.parse(raw) as Partial<Persisted>;
      const ownerId = parsed.ownerId ?? null;
      const entries = Array.isArray(parsed.entries) ? parsed.entries : [];
      // Saved before entries carried their owner: they were the queue's
      for (const e of entries) if (e.ownerId === undefined) e.ownerId = ownerId;
      // Nobody's, and empty: the same
      if (ownerId === null && !entries.length) this.deps.storage.clear();
      return {
        ownerId,
        entries,
        idMap: parsed.idMap ?? {},
        existingIds: parsed.existingIds ?? {},
        existingEditsDropped: parsed.existingEditsDropped ?? {},
        lastSyncedAt: parsed.lastSyncedAt ?? null,
        heldUntil: typeof parsed.heldUntil === 'number' ? parsed.heldUntil : 0,
        outageUntil: typeof parsed.outageUntil === 'number' ? parsed.outageUntil : 0,
      };
    } catch {
      return empty;
    }
  }

  private persist(): void {
    this.deps.storage.set(STORAGE_KEY, JSON.stringify(this.state));
  }

  /** Tests only. */
  dispose(): void {
    this.cancelTimer();
    this.cancelParkedRetry();
    this.unsubscribeCache?.();
    this.unsubscribeRegistry?.();
    this.listeners.clear();
  }
}
