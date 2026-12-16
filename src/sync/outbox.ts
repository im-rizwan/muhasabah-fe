import { hashKey, type QueryClient, type QueryKey } from '@tanstack/react-query';
import { toApiError, type ApiError } from '@/api/errors';
import type { KeyValueStorage } from '@/services/kv-storage';
import { uuid } from '@/utils/uuid';
import { backoffDelay, classifyFailure } from './classify';
import { getDefinition } from './registry';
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
  /** Sends one write with its Idempotency-Key; resolves with the unwrapped `data`. */
  send: (request: OutboxRequest & { idempotencyKey: string }) => Promise<unknown>;
  /** False while the connection is known to be down, so new writes wait for it instead of timing out. */
  canSend?: () => boolean;
  now?: () => number;
  random?: () => number;
  setTimer?: (fn: () => void, ms: number) => unknown;
  clearTimer?: (handle: unknown) => void;
}

export interface EnqueueResult {
  /** null when the write cancelled a pending one instead (an Undo of something not yet sent). */
  entryId: string | null;
  clientId: string;
}

interface Waiter {
  resolve: (data: unknown) => void;
  reject: (error: unknown) => void;
}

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

/**
 * The offline-first write queue.
 *
 * Every create, update and delete is applied to the query cache straight
 * away, saved on the device, then sent in the order it was made, one at a
 * time. Each entry keeps one Idempotency-Key for every retry, so the server
 * never saves it twice. Network errors wait for the connection; 5xx, 408 and
 * 429 retry with backoff; any other 4xx goes to the definition's conflict
 * handler, else the entry is dropped and its queries refreshed (rolled back).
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
  private inFlightId: string | null = null;
  private timer: unknown = null;
  private pendingInvalidate = new Map<string, QueryKey>();
  private listeners = new Set<(event: OutboxEvent) => void>();
  private waiters = new Map<string, Waiter[]>();
  private unsubscribeCache: (() => void) | null = null;

  constructor(deps: OutboxDeps) {
    this.deps = {
      canSend: () => true,
      now: Date.now,
      random: Math.random,
      setTimer: (fn, ms) => setTimeout(fn, ms),
      clearTimer: (handle) => clearTimeout(handle as ReturnType<typeof setTimeout>),
      ...deps,
    };
    this.state = this.load();
    this.unsubscribeCache = this.deps.queryClient.getQueryCache().subscribe((event) => {
      if (event.type !== 'updated' || event.action.type !== 'success' || event.action.manual) return;
      this.reapply(event.query.queryKey, event.query.queryHash);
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
   * Starts sending for this person. Entries left by someone else (a session
   * that ended at launch, then a different sign-in) are discarded: they must
   * never be sent under another account.
   */
  attach(ownerId: string): void {
    if (this.state.ownerId && this.state.ownerId !== ownerId && this.state.entries.length) {
      if (__DEV__) console.warn(`[sync] discarding ${this.state.entries.length} writes queued by another account`);
      this.reset();
    }
    this.ownerId = ownerId;
    this.state.ownerId = ownerId;
    this.persist();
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

  /** Forgets every entry and the owner. */
  clear(): void {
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
    this.emit({ type: 'changed', pending: 0 });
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

    // Undo of something not yet sent: cancel it (and anything that refers to it) rather than create then delete
    if (req.method === 'DELETE') {
      const created = this.state.entries.find(
        (e) => e.creates && e.id !== this.inFlightId && req.path.includes(e.clientId)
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
        this.emit({ type: 'changed', pending: this.state.entries.length });
        if (!this.state.entries.length) this.finishDrain();
        return { entryId: null, clientId };
      }
    }

    const entry: QueuedMutation = {
      id: uuid(),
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
    this.emit({ type: 'changed', pending: this.state.entries.length });
    if (this.deps.canSend()) void this.flush();
    return { entryId: entry.id, clientId };
  }

  /** Manual Retry (and foreground / reconnect): try the head of the queue now. */
  retry(): Promise<void> {
    const head = this.state.entries[0];
    if (head && head.nextAttemptAt > 0) {
      head.nextAttemptAt = 0;
      this.persist();
    }
    return this.flush();
  }

  /** Sends what's due, in order. Single-flight: concurrent calls share one pass. */
  flush(): Promise<void> {
    if (!this.ownerId) return Promise.resolve();
    if (this.running && this.flushing) return this.flushing;
    this.running = true;
    this.flushing = this.run();
    return this.flushing;
  }

  private async run(): Promise<void> {
    // `finally` runs in the same tick as the pass's last step, so a write
    // queued straight after starts a new pass instead of joining one that has ended
    try {
      this.cancelTimer();
      let announced = false;
      while (this.ownerId) {
        const entry = this.state.entries[0];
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

        this.inFlightId = entry.id;
        let data: unknown;
        let error: ApiError | null = null;
        try {
          data = await this.deps.send({
            method: entry.method,
            path: entry.path,
            body: entry.body,
            idempotencyKey: entry.idempotencyKey,
          });
        } catch (e) {
          error = toApiError(e);
        } finally {
          this.inFlightId = null;
        }

        // Cleared meanwhile (sign-out): forget the answer
        if (!this.state.entries.includes(entry)) continue;

        if (!error) {
          this.complete(entry, data);
          continue;
        }

        entry.lastError = { status: error.status, code: String(error.code), message: error.message };
        const kind = classifyFailure(error);

        if (kind === 'offline') {
          this.persist();
          this.emit({ type: 'offline' });
          return;
        }

        if (kind === 'later') {
          entry.attempts += 1;
          const delay = backoffDelay(entry.attempts, error, this.deps.random);
          entry.nextAttemptAt = this.deps.now() + delay;
          this.persist();
          this.emit({ type: 'failed', entry, error, retryAt: entry.nextAttemptAt });
          this.schedule(delay);
          return;
        }

        // Rejected: let the definition turn it into something that works
        entry.attempts += 1;
        const resolution = entry.replaced ? undefined : await this.resolveConflict(entry, error);
        if (!this.state.entries.includes(entry)) continue;
        if (resolution === 'resolved') {
          this.complete(entry, undefined);
          continue;
        }
        if (resolution) {
          entry.method = resolution.method;
          entry.path = resolution.path;
          entry.body = resolution.body;
          // A different request needs a different key (the server refuses a reused key with 422)
          entry.idempotencyKey = uuid();
          entry.replaced = true;
          entry.nextAttemptAt = 0;
          this.persist();
          continue;
        }
        this.drop(entry, error);
      }
  
    } finally {
      this.running = false;
    }
  }

  private async resolveConflict(entry: QueuedMutation, error: ApiError): Promise<OutboxRequest | 'resolved' | null> {
    const definition = getDefinition(entry.kind);
    if (!definition?.onConflict) return null;
    try {
      const result = await definition.onConflict(error, {
        request: { method: entry.method, path: entry.path, body: entry.body },
        vars: entry.vars,
      });
      return result ?? null;
    } catch (e) {
      if (__DEV__) console.warn(`[sync] conflict handler for "${entry.kind}" failed`, e);
      return null;
    }
  }

  private complete(entry: QueuedMutation, data: unknown): void {
    this.state.entries = this.state.entries.filter((e) => e !== entry);
    this.state.lastSyncedAt = this.deps.now();
    if (entry.creates) this.resolveId(entry.clientId, data);
    this.addInvalidations(entry.invalidate);
    this.persist();
    const definition = getDefinition(entry.kind);
    try {
      definition?.onSuccess?.(data, entry.vars, { clientId: entry.clientId, queryClient: this.deps.queryClient });
    } catch (e) {
      if (__DEV__) console.warn(`[sync] onSuccess for "${entry.kind}" failed`, e);
    }
    this.emit({ type: 'sent', entry, data });
    this.emit({ type: 'changed', pending: this.state.entries.length });
    this.settle(entry.id, null, data);
  }

  /** Drops a refused write and everything that depends on what it would have created. */
  private drop(entry: QueuedMutation, error: ApiError): void {
    const dropped = [entry];
    if (entry.creates) dropped.push(...this.state.entries.filter((e) => e !== entry && mentions(e, entry.clientId)));
    this.state.entries = this.state.entries.filter((e) => !dropped.includes(e));
    this.persist();
    // Roll back now: the refetch drops this change, and writes still queued are laid back over it
    const keys = new Map<string, QueryKey>();
    for (const e of dropped) for (const key of e.invalidate) keys.set(hashKey(key), key);
    for (const queryKey of keys.values()) void this.deps.queryClient.invalidateQueries({ queryKey });
    for (const e of dropped) this.settle(e.id, error);
    this.emit({ type: 'rejected', entry, error });
    this.emit({ type: 'changed', pending: this.state.entries.length });
  }

  /** The server's id for something created offline: swap it into every later entry. */
  private resolveId(clientId: string, data: unknown): void {
    const id = data && typeof data === 'object' ? (data as { id?: unknown }).id : undefined;
    if (typeof id !== 'string' && typeof id !== 'number') return;
    const real = String(id);
    for (const e of this.state.entries) {
      e.path = replaceAll(e.path, clientId, real);
      e.body = rewrite(e.body, clientId, real);
      e.vars = rewrite(e.vars, clientId, real);
    }
    this.state.idMap[clientId] = real;
    const keys = Object.keys(this.state.idMap);
    for (const key of keys.slice(0, Math.max(0, keys.length - ID_MAP_LIMIT))) delete this.state.idMap[key];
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

  /** A query came back from the server: lay the pending writes over it again, in order. */
  private reapply(queryKey: QueryKey, queryHash: string): void {
    if (!this.state.entries.length) return;
    let data = this.deps.queryClient.getQueryData(queryKey);
    let changed = false;
    for (const entry of this.state.entries) {
      const definition = getDefinition(entry.kind);
      for (const update of definition?.optimistic ?? []) {
        if (hashKey(update.queryKey(entry.vars)) !== queryHash) continue;
        data = update.update(data, entry.vars, { clientId: entry.clientId });
        changed = true;
      }
    }
    if (changed) this.deps.queryClient.setQueryData(queryKey, data);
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
      return {
        ownerId: parsed.ownerId ?? null,
        entries: Array.isArray(parsed.entries) ? parsed.entries : [],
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
    this.listeners.clear();
  }
}
