import { hashKey, type QueryClient, type QueryKey } from '@tanstack/react-query';
import { isAxiosError } from 'axios';
import { ApiError, isApiError, toApiError } from '@/api/errors';
import type { KeyValueStorage } from '@/services/kv-storage';
import { uuid } from '@/utils/uuid';
import { backoffDelay, classifyFailure, PARK_AFTER_ATTEMPTS } from './classify';
import { getDefinition, onDefinitionAdded } from './registry';
import type { OfflineMutationDefinition, OutboxEvent, OutboxRequest, QueuedMutation } from './types';

const STORAGE_KEY = 'outbox.v1';
/** Local ids already swapped for server ids; kept so a late Undo can still find the real id. */
const ID_MAP_LIMIT = 200;
const LOCAL_ID_PREFIX = 'local-';

interface Persisted {
  ownerId: string | null;
  entries: QueuedMutation[];
  idMap: Record<string, string>;
  lastSyncedAt: number | null;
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
}

interface Waiter {
  resolve: (data: unknown) => void;
  reject: (error: unknown) => void;
}

/** What a conflict handler's answer means for the entry. */
type ConflictOutcome =
  | { type: 'replace'; request: OutboxRequest }
  | { type: 'resolved'; data: unknown }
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
  return entry.path.includes(id) || (entry.body !== undefined && JSON.stringify(entry.body).includes(id));
}

/** `entry` must wait for `before`: it uses what `before` creates, or writes the same resource after it. */
function dependsOn(entry: QueuedMutation, before: QueuedMutation): boolean {
  if (before.creates && mentions(entry, before.clientId)) return true;
  return before.method !== 'POST' && entry.path === before.path;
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
 * and, after PARK_AFTER_ATTEMPTS, the entry is parked (kept, skipped with
 * what depends on it, until a manual retry); any other 4xx goes to the
 * definition's conflict handler, else the entry is dropped and its queries
 * refreshed (rolled back).
 *
 * An entry is only sent once its definition is registered (see
 * definitions.ts), and only for the account that made it.
 *
 * While entries are pending, their optimistic changes are re-applied to any
 * query the server refreshes, so a refetch never hides a write that hasn't
 * been sent yet. Queries are invalidated once the queue drains.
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
  /** Queries refetched while the in-flight write was out; it is laid back over them if it fails. */
  private skippedWhileInFlight = new Map<string, QueryKey>();
  private timer: unknown = null;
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

  /** Entries parked after repeated failures: kept, but not sent until `retry({ parked: true })`. */
  get parkedCount(): number {
    return this.state.entries.filter((e) => e.parked).length;
  }

  get lastSyncedAt(): number | null {
    return this.state.lastSyncedAt;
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
   */
  attach(ownerId: string): void {
    if (this.state.ownerId !== null && this.state.ownerId !== ownerId) {
      // The last account's id map and sync time aren't this one's
      this.state.idMap = {};
      this.state.lastSyncedAt = null;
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
    this.persist();
    this.emitChanged();
    void this.flush();
  }

  /** Stops sending (entries stay on the device). */
  detach(): void {
    this.ownerId = null;
    this.cancelTimer();
  }

  /**
   * Sign-out: one last bounded attempt to send what's pending while the
   * session is still valid, then everything left is discarded. Resolves with
   * the number of writes that were discarded unsent.
   */
  async drainForSignOut(timeoutMs: number): Promise<number> {
    if (this.ownerId && this.state.entries.length && this.deps.canSend()) {
      let timeout: unknown = null;
      await Promise.race([
        this.retry(),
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
    this.skippedWhileInFlight.clear();
    this.detach();
    this.reset();
    this.state.ownerId = null;
    this.persist();
  }

  private reset(): void {
    const dropped = this.state.entries;
    this.state = { ownerId: this.state.ownerId, entries: [], idMap: {}, lastSyncedAt: null };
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

    this.applyOptimistic(definition, mapped, ctx);
    const invalidate = definition.invalidate?.(mapped) ?? [];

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
        return { entryId: null, clientId };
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
    return { entryId: entry.id, clientId };
  }

  /**
   * Foreground / reconnect: try the next entry now, skipping its backoff.
   * Manual Retry also passes `parked: true`, which gives parked entries a
   * fresh set of attempts.
   */
  retry(options: { parked?: boolean } = {}): Promise<void> {
    let changed = false;
    if (options.parked) {
      for (const e of this.state.entries) {
        if (!e.parked) continue;
        e.parked = false;
        e.attempts = 0;
        e.nextAttemptAt = 0;
        changed = true;
      }
    }
    const next = this.nextEntry();
    if (next && next.nextAttemptAt > 0) {
      next.nextAttemptAt = 0;
      changed = true;
    }
    if (changed) {
      this.persist();
      this.emitChanged();
    }
    return this.flush();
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
   * The first entry that may be sent: not parked, made by the attached
   * account, its definition registered, and not waiting on an earlier entry
   * that is held for one of these reasons.
   */
  private nextEntry(): QueuedMutation | undefined {
    const held: QueuedMutation[] = [];
    for (const e of this.state.entries) {
      const registered = !!getDefinition(e.kind);
      if (!registered && __DEV__ && !this.warnedKinds.has(e.kind)) {
        this.warnedKinds.add(e.kind);
        console.warn(`[sync] "${e.kind}" isn't registered; its writes wait (add its module to src/sync/definitions.ts)`);
      }
      if (e.parked || e.ownerId !== this.ownerId || !registered || held.some((h) => dependsOn(e, h))) {
        held.push(e);
        continue;
      }
      return e;
    }
    return undefined;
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
          this.finishDrain();
          return;
        }
        const wait = entry.nextAttemptAt - this.deps.now();
        if (wait > 0) {
          this.schedule(wait);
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
        const skipped = [...this.skippedWhileInFlight.values()];
        this.skippedWhileInFlight.clear();

        if (!this.state.entries.includes(entry)) continue;

        if (!error) {
          this.complete(entry, data);
          continue;
        }

        entry.lastError = { status: error.status, code: String(error.code), message: error.message };
        const kind = classifyFailure(error, entry.method);

        if (kind === 'done') {
          this.complete(entry, undefined);
          continue;
        }

        // Still pending: put it back over anything refetched while it was out
        this.reapplyEntry(entry, skipped);

        if (kind === 'offline') {
          this.persist();
          this.emit({ type: 'offline' });
          return;
        }

        if (kind === 'later') {
          if (this.retryLater(entry, error)) return;
          continue;
        }

        // Rejected: let the definition turn it into something that works
        const outcome: ConflictOutcome = entry.replaced ? { type: 'drop' } : await this.resolveConflict(entry, error);
        if (!current()) return;
        if (!this.state.entries.includes(entry)) continue;
        switch (outcome.type) {
          case 'resolved':
            this.complete(entry, outcome.data);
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
              this.persist();
              this.emit({ type: 'offline' });
              return;
            }
            if (this.retryLater(entry, outcome.error)) return;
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
   * A try that got an answer but no success: back off, or park the entry once
   * it has failed PARK_AFTER_ATTEMPTS times. True when the pass should stop
   * (a backoff is scheduled); false to go on with the entries that don't
   * depend on a parked one.
   */
  private retryLater(entry: QueuedMutation, error: ApiError): boolean {
    entry.attempts += 1;
    if (entry.attempts >= PARK_AFTER_ATTEMPTS) {
      entry.parked = true;
      entry.nextAttemptAt = 0;
      this.persist();
      if (__DEV__) console.warn(`[sync] parked "${entry.kind}" after ${entry.attempts} failed tries`, error);
      this.emit({ type: 'parked', entry, error });
      this.emitChanged();
      return false;
    }
    const delay = backoffDelay(entry.attempts, error, this.deps.random);
    entry.nextAttemptAt = this.deps.now() + delay;
    this.persist();
    this.emit({ type: 'failed', entry, error, retryAt: entry.nextAttemptAt });
    this.schedule(delay);
    return true;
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
      if (result === 'resolved') return { type: 'resolved', data: undefined };
      if ('resolved' in result) return { type: 'resolved', data: result.data };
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

  private complete(entry: QueuedMutation, data: unknown): void {
    this.state.entries = this.state.entries.filter((e) => e !== entry);
    this.state.lastSyncedAt = this.deps.now();
    // A create with no server id to swap in: what refers to its local id can't be sent
    if (entry.creates && !this.resolveId(entry, data)) this.dropDependents(entry);
    this.addInvalidations(entry.invalidate);
    this.persist();
    const definition = getDefinition(entry.kind);
    try {
      definition?.onSuccess?.(data, entry.vars, { clientId: entry.clientId, queryClient: this.deps.queryClient });
    } catch (e) {
      if (__DEV__) console.warn(`[sync] onSuccess for "${entry.kind}" failed`, e);
    }
    this.emit({ type: 'sent', entry, data });
    this.emitChanged();
    this.settle(entry.id, null, data);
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
   * mapped to the real id) finds the row. False when the answer has no id.
   */
  private resolveId(entry: QueuedMutation, data: unknown): boolean {
    const id = data && typeof data === 'object' ? (data as { id?: unknown }).id : undefined;
    if (typeof id !== 'string' && typeof id !== 'number') return false;
    const { clientId } = entry;
    const real = String(id);
    for (const e of this.state.entries) {
      e.path = replaceAll(e.path, clientId, real);
      e.body = rewrite(e.body, clientId, real);
      e.vars = rewrite(e.vars, clientId, real);
    }
    for (const update of getDefinition(entry.kind)?.optimistic ?? []) {
      const queryKey = update.queryKey(entry.vars);
      const old = this.deps.queryClient.getQueryData(queryKey);
      const next = rewrite(old, clientId, real);
      if (next !== old) this.deps.queryClient.setQueryData(queryKey, next);
    }
    this.state.idMap[clientId] = real;
    const keys = Object.keys(this.state.idMap);
    for (const key of keys.slice(0, Math.max(0, keys.length - ID_MAP_LIMIT))) delete this.state.idMap[key];
    return true;
  }

  /** Swaps local ids that already have a server id (e.g. Undo after the create was sent). */
  private mapIds<T>(value: T): T {
    let out = value;
    const json = value === undefined ? '' : JSON.stringify(value);
    if (!json.includes(LOCAL_ID_PREFIX)) return value;
    for (const [local, real] of Object.entries(this.state.idMap)) out = rewrite(out, local, real);
    return out;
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

  private applyOptimistic<TVars, TData>(
    definition: OfflineMutationDefinition<TVars, TData>,
    vars: TVars,
    ctx: { clientId: string }
  ): void {
    for (const update of definition.optimistic ?? []) {
      const queryKey = update.queryKey(vars);
      void this.deps.queryClient.cancelQueries({ queryKey });
      this.deps.queryClient.setQueryData(queryKey, (old: unknown) => update.update(old, vars, ctx));
    }
  }

  /**
   * A query came back from the server: lay the pending writes over it again,
   * in order. The write in flight is left out (the server may already have
   * it, and an updater that appends would show it twice); if it then fails
   * it is laid back over these queries (reapplyEntry).
   */
  private reapply(queryKey: QueryKey, queryHash: string): void {
    if (!this.state.entries.length) return;
    let data = this.deps.queryClient.getQueryData(queryKey);
    let changed = false;
    for (const entry of this.state.entries) {
      const definition = getDefinition(entry.kind);
      for (const update of definition?.optimistic ?? []) {
        if (hashKey(update.queryKey(entry.vars)) !== queryHash) continue;
        if (entry.id === this.inFlightId) {
          this.skippedWhileInFlight.set(queryHash, queryKey);
          continue;
        }
        data = update.update(data, entry.vars, { clientId: entry.clientId });
        changed = true;
      }
    }
    if (changed) this.deps.queryClient.setQueryData(queryKey, data);
  }

  /** Lays one still-pending write over the given queries. */
  private reapplyEntry(entry: QueuedMutation, queryKeys: QueryKey[]): void {
    if (!queryKeys.length) return;
    const hashes = new Set(queryKeys.map((k) => hashKey(k)));
    for (const update of getDefinition(entry.kind)?.optimistic ?? []) {
      const queryKey = update.queryKey(entry.vars);
      if (!hashes.has(hashKey(queryKey))) continue;
      this.deps.queryClient.setQueryData(queryKey, (old: unknown) => update.update(old, entry.vars, { clientId: entry.clientId }));
    }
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
    const empty: Persisted = { ownerId: null, entries: [], idMap: {}, lastSyncedAt: null };
    const raw = this.deps.storage.getString(STORAGE_KEY);
    if (!raw) return empty;
    try {
      const parsed = JSON.parse(raw) as Partial<Persisted>;
      const ownerId = parsed.ownerId ?? null;
      const entries = Array.isArray(parsed.entries) ? parsed.entries : [];
      // Saved before entries carried their owner: they were the queue's
      for (const e of entries) if (e.ownerId === undefined) e.ownerId = ownerId;
      return {
        ownerId,
        entries,
        idMap: parsed.idMap ?? {},
        lastSyncedAt: parsed.lastSyncedAt ?? null,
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
    this.unsubscribeCache?.();
    this.unsubscribeRegistry?.();
    this.listeners.clear();
  }
}
