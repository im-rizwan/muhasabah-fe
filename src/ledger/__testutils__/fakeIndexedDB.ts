/**
 * As much of IndexedDB as the app uses, with the rules that trip people up:
 * a transaction closes as soon as nothing is asked of it for a turn, a
 * failed one keeps nothing, two that write to one store take turns, and what
 * is stored is a copy. `dump` is what
 * someone with the browser's files would see.
 */
type Rows = Map<string, unknown>;
interface Store {
  /** Those that write to it, or want to: only the first may go on. */
  writers: Transaction[];
  keyPath: string | null;
  rows: Rows;
}
class Request<T> {
  result!: T;
  error: Error | null = null;
  onsuccess: (() => void) | null = null;
  onerror: (() => void) | null = null;
  onupgradeneeded: (() => void) | null = null;
}
/** CryptoKeys stay what they are, bytes are copied, and what can't be stored is refused. */
function copied(value: unknown): unknown {
  if (value === null || typeof value !== 'object') {
    if (typeof value === 'function') throw new Error('DataCloneError');
    return value;
  }
  if (ArrayBuffer.isView(value)) return new Uint8Array(value as Uint8Array);
  if (Object.prototype.toString.call(value) === '[object CryptoKey]') return value;
  if (Array.isArray(value)) return value.map(copied);
  return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, copied(v)]));
}

export class FakeIndexedDB {
  readonly databases = new Map<string, Map<string, Store>>();
  private readonly open_ = new Map<string, Set<Database>>();
  /** The next transaction that writes fails as it ends. */
  failNext = false;

  open(name: string): Request<Database> {
    const request = new Request<Database>();
    setImmediate(() => {
      const fresh = !this.databases.has(name);
      if (fresh) this.databases.set(name, new Map());
      const db = new Database(this, this.databases.get(name)!, () => this.open_.get(name)?.delete(db));
      this.open_.set(name, (this.open_.get(name) ?? new Set()).add(db));
      request.result = db;
      if (fresh) request.onupgradeneeded?.();
      request.onsuccess?.();
    });
    return request;
  }
  deleteDatabase(name: string): Request<undefined> {
    const request = new Request<undefined>();
    setImmediate(() => {
      for (const db of this.open_.get(name) ?? []) db.onversionchange?.();
      if (this.open_.get(name)?.size) throw new Error(`${name} is still open somewhere, so deleting it would wait for ever`);
      this.databases.delete(name);
      request.onsuccess?.();
    });
    return request;
  }
  /** Everything that is stored, as text; a key that can't be read out shows only what it is. */
  dump(): string {
    const plain = (value: unknown): unknown => {
      if (value === null || typeof value !== 'object') return value;
      if (ArrayBuffer.isView(value)) return Buffer.from(value as Uint8Array).toString('latin1');
      if (Object.prototype.toString.call(value) === '[object CryptoKey]') return { key: (value as CryptoKey).algorithm.name, extractable: (value as CryptoKey).extractable, usages: (value as CryptoKey).usages };
      if (Array.isArray(value)) return value.map(plain);
      return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, plain(v)]));
    };
    return JSON.stringify([...this.databases].map(([name, stores]) => [name, [...stores].map(([store, { rows }]) => [store, [...rows].map(([k, v]) => [k, plain(v)])])]));
  }
}

class Database {
  onversionchange: (() => void) | null = null;
  private closed = false;
  constructor(private readonly at: FakeIndexedDB, readonly stores: Map<string, Store>, private readonly left: () => void) {}
  createObjectStore = (name: string, { keyPath = null }: { keyPath?: string | null } = {}) => void this.stores.set(name, { keyPath, rows: new Map(), writers: [] });
  transaction(names: string | string[], mode: string = 'readonly') {
    if (this.closed) throw new Error('InvalidStateError');
    return new Transaction(this.at, this.stores, new Set([names].flat()), mode === 'readwrite');
  }
  close = () => {
    this.closed = true;
    this.left();
  };
}

class Transaction {
  oncomplete: (() => void) | null = null;
  onerror: (() => void) | null = null;
  onabort: (() => void) | null = null;
  error: Error | null = null;
  private readonly asked: { work: () => void; fail: () => void }[] = [];
  private committed = false;
  private readonly before = new Map<string, Rows>();
  private over = false;
  constructor(private readonly at: FakeIndexedDB, private readonly stores: Map<string, Store>, private readonly names: Set<string>, private readonly writes: boolean) {
    if (writes) for (const name of names) stores.get(name)!.writers.push(this);
    setImmediate(this.begin);
  }
  private readonly begin = () => {
    if (this.over) return;
    if (this.writes && [...this.names].some((name) => this.stores.get(name)!.writers[0] !== this)) return void setImmediate(this.begin);
    for (const name of this.names) this.before.set(name, new Map(this.stores.get(name)!.rows));
    this.step();
  };
  private readonly step = () => {
    if (this.over) return;
    const next = this.asked.shift();
    if (next) {
      next.work();
      // Whoever waits for the answer may ask for more before it closes
      setImmediate(this.step);
      return;
    }
    this.over = true;
    if (this.writes) for (const name of this.names) this.stores.get(name)!.writers.shift();
    if (this.writes && this.at.failNext) {
      this.at.failNext = false;
      for (const [name, rows] of this.before) this.stores.get(name)!.rows = rows;
      this.error = new Error('QuotaExceededError');
      this.onabort?.();
    } else this.oncomplete?.();
  };
  /** What was asked for and not answered yet fails, and so does the transaction. */
  abort = () => {
    if (this.over || this.committed) throw new Error('InvalidStateError');
    this.over = true;
    const unanswered = this.asked.splice(0);
    for (const [name, rows] of this.before) this.stores.get(name)!.rows = rows;
    if (this.writes)
      for (const name of this.names) {
        const { writers } = this.stores.get(name)!;
        writers.splice(writers.indexOf(this), 1);
      }
    setImmediate(() => {
      for (const { fail } of unanswered) fail();
      this.onabort?.();
    });
  };
  /** Nothing more is asked, and it ends by itself. */
  commit = () => {
    if (this.over || this.committed) throw new Error('InvalidStateError');
    this.committed = true;
  };
  objectStore(name: string) {
    if (!this.names.has(name)) throw new Error('NotFoundError');
    const store = this.stores.get(name)!;
    const ask = <T>(work: () => T, write = false): Request<T> => {
      if (this.over || this.committed) throw new Error('TransactionInactiveError');
      if (write && !this.writes) throw new Error('ReadOnlyError');
      const request = new Request<T>();
      this.asked.push({
        work: () => {
          request.result = work();
          request.onsuccess?.();
        },
        fail: () => {
          request.error = new Error('AbortError');
          request.onerror?.();
        },
      });
      return request;
    };
    return {
      get: (key: string) => ask(() => copied(store.rows.get(key))),
      getAll: () => ask(() => [...store.rows.values()].map(copied)),
      delete: (key: string) => ask(() => void store.rows.delete(key), true),
      put: (value: unknown, key?: string) => {
        const kept = copied(value);
        return ask(() => void store.rows.set(store.keyPath ? (kept as Record<string, string>)[store.keyPath]! : key!, kept), true);
      },
    };
  }
}
/** Tabs take turns by name. */
export class FakeLocks {
  private readonly last = new Map<string, Promise<unknown>>();
  request = <T>(name: string, ...rest: [work: () => Promise<T>] | [options: { signal?: AbortSignal }, work: () => Promise<T>]): Promise<T> => {
    const [{ signal }, work] = rest.length === 1 ? [{} as { signal?: AbortSignal }, rest[0]] : rest;
    let granted = false;
    const turn = (this.last.get(name) ?? Promise.resolve()).then(() => {
      granted = true;
      if (signal?.aborted) throw new Error('AbortError');
      return work();
    });
    this.last.set(name, turn.catch(() => undefined));
    if (!signal) return turn;
    const givenUp = new Promise<never>((_, reject) => signal.addEventListener('abort', () => !granted && reject(new Error('AbortError'))));
    return Promise.race([turn, givenUp]);
  };
}
