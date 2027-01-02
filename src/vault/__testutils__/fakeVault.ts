import type { ArrivalApi, ArrivalState, Asking, VaultApi, VaultNext, VaultState, VaultWrite, Waits } from '@/api/vault';
import type { AuthResponse } from '@/api/types';
import { sha256 } from '@noble/hashes/sha2';
import { FakeVault } from '@/ledger/__testutils__/vaultServer';
import { checkOf } from '@/ledger/sync';
import { fromBase64, fromBase64Url } from '../bytes';
import { tokenHash } from '../format';

const PERSON = { id: 'u1', isEmailVerified: true, lastLoginAt: null, isActive: true, createdAt: '2026-12-01T09:00:00.000Z', updatedAt: '2026-12-01T09:00:00.000Z' };

export class Refused extends Error {
  constructor(readonly code: string, readonly details?: Record<string, unknown>) {
    super(code);
  }
}

/** The whole of an account's vault on the server, as ENCRYPTION.md describes it. `lose` drops the next answer. */
export class FakeAccount {
  vault: (Omit<VaultWrite, 'beside'> & { version: number }) | null = null;
  /** Vaults beside this one, for someone who started again without their key. */
  beside: FakeAccount[] = [];
  /** Null: the server from before it knew of any. */
  mostBeside: number | null = 2;
  private over: FakeAccount | null = null;
  /** A device with the key stopped something in the last 30 days. */
  held = false;
  /** Ids that are used up for good. */
  private readonly removed = new Set<string>();
  erased: string | null = null;
  records = new FakeVault('');
  readonly transfers = new Map<string, string>();
  /** New devices that show a QR code. */
  readonly arrivals = new Map<string, { claim: string; scanned?: boolean; box?: string; vaultId?: string; keyNumber?: number }>();
  /** What the server says about one. */
  newcomer: Asking = { device: 'Chrome on Windows', near: true, beside: true };
  /** Who the session is for that a new device gets. Null: the phone that let it in is gone. */
  session: AuthResponse | null = { user: { ...PERSON, email: 'a@b.c' }, tokens: { accessToken: 'access', refreshToken: 'refresh' } } as never;
  /** Everything that was ever sent, as text. */
  readonly seen: string[] = [];
  lose: 'before' | 'after' | null = null;
  /** The same, for the next request of one kind. */
  cut: { what: string; when: 'before' | 'after' } | null = null;
  /** What is getting ready beside the vault. */
  next: (VaultNext & { version: number; boxes: Map<string, string> }) | null = null;
  private last: { next: string; answer: VaultState } | null = null;
  asideCount = 0;
  signedOut = 0;
  /** Nothing about records gets through. */
  offline = false;
  /** With a password: some things ask for it first. */
  password: string | null = null;
  /** The password was given in the last minutes. */
  confirmed = false;
  waits: Waits = { removalDue: null, emailChangeDue: null };

  private async asked<T>(what: string, body: unknown, work: () => T): Promise<T> {
    const top = this.over ?? this;
    top.seen.push(JSON.stringify([what, body]));
    let { lose } = top;
    top.lose = null;
    if (top.cut?.what === what) {
      lose = top.cut.when;
      top.cut = null;
    }
    if (lose === 'before') throw new Refused('NETWORK_ERROR');
    const answer = work();
    if (lose === 'after') throw new Refused('NETWORK_ERROR');
    return JSON.parse(JSON.stringify(answer ?? null)) as T;
  }
  private through() {
    if ((this.over ?? this).offline) throw new Refused('NETWORK_ERROR');
  }
  private asks() {
    const { password, confirmed } = this.over ?? this;
    if (password !== null && !confirmed) throw new Refused('CONFIRM_PASSWORD');
  }
  private readonly hashes = new Set<string>();
  /** The way back from each key, which a nightly copy doesn't take away. */
  journal: { keyNumber: number; previousWrap: string }[] = [];
  private known(token: string | undefined) {
    const hash = token && tokenHash(fromBase64(token));
    if (!hash || !this.vault || hash !== this.vault.writeTokenHash) throw new Refused(hash && this.hashes.has(hash) ? 'KEY_REPLACED' : 'WRITE_TOKEN_WRONG');
  }
  /** What the vault holds, without what the test has set about the account. */
  private put(vault: VaultWrite) {
    const { beside: _beside, ...rest } = vault;
    this.vault = { ...rest, version: 1 };
    const { generation } = (this.over ?? this).records;
    this.records = Object.assign(new FakeVault(vault.vaultId), { generation, keyNumber: vault.keyNumber });
    this.next = this.last = null;
  }
  private atVault = (vaultId: string): FakeAccount => (this.mostBeside === null ? undefined : this.beside.find((one) => one.vault?.vaultId === vaultId)) ?? this;
  /** It goes, and the oldest one beside it takes its place. */
  erase({ at = '2026-12-23T00:00:00.000Z' } = {}) {
    if (this.vault) this.removed.add(this.vault.vaultId);
    this.vault = null;
    this.erased = at;
    this.waits = { removalDue: null, emailChangeDue: null };
    const next = this.beside.shift();
    if (!next) return;
    next.over = null;
    const { vault, records, waits, journal, hashes, transfers, last } = next;
    Object.assign(this, { vault, records, waits, journal, next: next.next, last });
    for (const hash of hashes) this.hashes.add(hash);
    for (const [id, box] of transfers) this.transfers.set(id, box);
  }
  private state = (): VaultState => {
    const { writeTokenHash: _hash, ...rest } = this.vault!;
    const { rows, now } = this.records;
    const lowest = Math.min(rest.keyNumber, ...[...rows.values()].map((r) => r.keyNumber), now?.keyNumber ?? rest.keyNumber);
    return { ...rest, earlierWraps: this.journal.filter((w) => w.keyNumber < rest.keyNumber && w.keyNumber > lowest), removalDue: this.waits.removalDue, generation: this.records.generation, ...(this.over || this.mostBeside === null ? null : { beside: this.beside.map((one) => one.state()) }) };
  };

  readonly api: VaultApi = {
    read: () => this.asked('GET /vault', null, () => (this.vault ? this.state() : { erased: this.erased })),
    write: (vault) =>
      this.asked('PUT /vault', vault, () => {
        if (vault.beside && this.mostBeside === null) throw new Refused('VALIDATION_ERROR');
        if (this.vault && (!vault.beside || [this, ...this.beside].some((one) => one.vault?.vaultId === vault.vaultId))) throw new Refused('VAULT_EXISTS');
        if (this.removed.has(vault.vaultId)) throw new Refused('VAULT_REMOVED');
        if (!this.vault) {
          this.put(vault);
          return this.state();
        }
        if (this.beside.length >= this.mostBeside!) throw new Refused('BESIDE_FULL');
        const one = new FakeAccount();
        one.over = this;
        one.put(vault);
        this.beside.push(one);
        return one.state();
      }),
    begin: (next, token) =>
      this.asked('POST /next', next, () => {
        if (!this.vault) throw new Refused('VAULT_NOT_FOUND');
        this.known(token);
        this.asks();
        if (next.keyNumber < this.vault.keyNumber || (next.keyNumber === this.vault.keyNumber && next.writeTokenHash !== this.vault.writeTokenHash)) throw new Refused('VALIDATION_ERROR');
        if (next.signOutOthers) this.signedOut += 1;
        if (this.next?.id !== next.id) this.next = { ...next, version: this.vault.version, boxes: new Map() };
        this.last = null;
      }),
    ready: (next, changes, token) =>
      this.asked('POST /next/records', changes, () => {
        this.through();
        this.known(token);
        if (this.next?.id !== next) throw new Refused('NEXT_NOT_FOUND');
        for (const { id, box } of changes) this.next.boxes.set(id, box);
      }),
    take: (take, token) =>
      this.asked('POST /next/take', take, () => {
        if (this.last?.next === take.next) return this.last.answer;
        this.known(token);
        const { next, vault, records } = this;
        if (!vault || next?.id !== take.next) throw new Refused('NEXT_NOT_FOUND');
        if (next.version !== vault.version) throw new Refused('VAULT_CHANGED');
        if (next.keyNumber > vault.keyNumber) {
          if (records.revision > Number(take.after) || (records.now?.tag ?? null) !== take.nowTag) throw new Refused('RECORDS_CHANGED');
          if (Number(take.after) > records.revision) throw new Refused('CURSOR_AHEAD');
          if (next.boxes.size !== take.records || checkOf([...next.boxes].map(([id, box]) => ({ id: fromBase64Url(id), hash: sha256(fromBase64(box)) }))) !== take.check) throw new Refused('NEXT_CHANGED');
          const present = [...records.rows.values()].filter((r) => r.keyNumber === vault.keyNumber).length;
          const there = Math.max(present, records.rows.size - present);
          if (next.boxes.size + take.leaving! < there) throw new Refused('RECORDS_MISSING', { present: there, there: next.boxes.size });
          this.asideCount += 1;
          records.replaceAll(next.boxes, next.keyNumber, take.now!);
          this.transfers.clear();
        }
        this.hashes.add(vault.writeTokenHash);
        if (next.keyNumber > vault.keyNumber && next.previousWrap) this.journal.unshift({ keyNumber: next.keyNumber, previousWrap: next.previousWrap });
        this.vault = { vaultId: vault.vaultId, keyNumber: next.keyNumber, recoveryWrap: next.recoveryWrap, previousWrap: next.previousWrap, writeTokenHash: next.writeTokenHash, version: vault.version + 1 };
        this.next = null;
        this.last = { next: take.next, answer: this.state() };
        return this.last.answer;
      }),
    remove: (token) =>
      this.asked('POST /vault/removal', null, () => {
        if (!this.vault) throw new Refused('VAULT_NOT_FOUND');
        if (!token) {
          if (this.held) throw new Refused('REMOVAL_HELD');
          for (const one of [this, ...this.beside]) if (!one.waits.removalDue) one.waits = { ...one.waits, removalDue: '2027-01-06T10:00:00.000Z', kind: 'vault' };
          return { removalDue: this.waits.removalDue! };
        }
        this.known(token);
        this.asks();
        if (this.over) {
          this.over.beside = this.over.beside.filter((one) => one !== this);
          this.over.removed.add(this.vault!.vaultId);
        } else this.erase();
        return null;
      }),
    confirm: (password) =>
      this.asked('POST /confirm', null, () => {
        if (password !== this.password) throw new Refused('INVALID_PASSWORD');
        this.confirmed = true;
      }),
    waits: (vaultId, token) =>
      this.asked('GET /vault/removal', null, () => {
        const one = this.atVault(vaultId);
        if (one !== this) {
          one.known(token);
          return one.waits;
        }
        if (this.vault?.vaultId !== vaultId) throw new Refused('WRITE_TOKEN_WRONG');
        this.known(token);
        return this.waits;
      }),
    stop: (vaultId, token) =>
      this.asked('DELETE /vault/removal', null, () => {
        if (this.vault?.vaultId !== vaultId) throw new Refused('WRITE_TOKEN_WRONG');
        this.known(token);
        this.waits = { removalDue: null, emailChangeDue: null };
      }),
    leave: (id, box, token) =>
      this.asked('POST /transfers', { id, box }, () => {
        this.known(token);
        this.asks();
        this.transfers.set(id, box);
        return { expiresAt: 'soon' };
      }),
    collect: (id) => this.asked('POST /transfers/collect', { id }, () => this.transfers.get(id) ?? null),
    collected: (id) => this.asked('POST /transfers/done', { id }, () => void this.transfers.delete(id)),
    look: (id) =>
      this.asked('POST /arrivals/look', { id }, () => {
        const a = this.arrivals.get(id);
        if (!a || a.box) throw new Refused('ARRIVAL_NOT_FOUND');
        a.scanned = true;
        return this.newcomer;
      }),
    letIn: (id, box, token) =>
      this.asked('POST /arrivals/let-in', { id, box }, () => {
        const a = (this.over ?? this).arrivals.get(id);
        if (!a?.scanned || a.box) throw new Refused('ARRIVAL_NOT_FOUND');
        this.known(token);
        this.asks();
        Object.assign(a, { box, vaultId: this.vault!.vaultId, keyNumber: this.vault!.keyNumber });
      }),
    turnAway: (id) => this.asked('POST /arrivals/turn-away', { id }, () => void this.arrivals.delete(id)),
    records: (token) => ({
      read: async (after, now) => {
        this.through();
        if (!this.vault) throw new Refused('VAULT_NOT_FOUND');
        return this.records.server.read(after, now);
      },
      save: async (changes, line) => {
        this.through();
        this.known(token);
        (this.over ?? this).seen.push(JSON.stringify(changes));
        return this.records.server.save(changes, line);
      },
      saveNow: async (now) => {
        this.through();
        this.known(token);
        (this.over ?? this).seen.push(JSON.stringify(now));
        return this.records.server.saveNow(now);
      },
      olderNows: async () => {
        this.through();
        return this.records.server.olderNows();
      },
    }),
    joined: ({ vaultId, writeToken }, token) =>
      this.asked('POST /vault/joined', { vaultId, writeToken }, () => {
        this.known(token);
        const top = this.over ?? this;
        const gone = top.beside.find((one) => one.vault!.vaultId === vaultId);
        if (!gone && top.vault!.vaultId === vaultId) throw new Refused('NOT_BESIDE');
        gone?.known(writeToken);
        if (gone) {
          top.beside = top.beside.filter((one) => one !== gone);
          top.removed.add(vaultId);
          if (this.waits.kind !== 'account') this.waits = { ...this.waits, removalDue: null };
        }
      }),
    at: (vaultId) => {
      // Looked up at each request: it may take the account's place, or go, in between
      const now = () => this.atVault(vaultId).api;
      return new Proxy({} as VaultApi, {
        get: (_, name: keyof VaultApi) =>
          name === 'records'
            ? (token: string) => new Proxy({} as ReturnType<VaultApi['records']>, { get: (__, what: keyof ReturnType<VaultApi['records']>) => (...args: never[]) => (now().records(token)[what] as (...a: never[]) => unknown)(...args) })
            : (...args: never[]) => (now()[name] as (...a: never[]) => unknown)(...args),
      });
    },
  };

  private claimed(id: string, claim: string) {
    const a = this.arrivals.get(id);
    return a?.claim === claim ? a : null;
  }
  /** The same server, for a device that isn't signed in yet. */
  readonly arriving: ArrivalApi = {
    begin: (id, claim) => this.asked('POST /arrivals', { id, claim }, () => void this.arrivals.set(id, { claim })),
    collect: (id, claim) =>
      this.asked('POST /arrivals/collect', { id, claim }, (): ArrivalState | null => {
        const a = this.claimed(id, claim);
        if (!a) return null;
        return a.box ? { state: 'ready', box: a.box, vaultId: a.vaultId!, keyNumber: a.keyNumber! } : { state: a.scanned ? 'scanned' : 'waiting' };
      }),
    enter: (id, claim) => this.asked('POST /arrivals/enter', { id, claim }, () => (this.claimed(id, claim)?.box ? this.session : null)),
    over: (id, claim) => this.asked('POST /arrivals/over', { id, claim }, () => void (this.claimed(id, claim) && this.arrivals.delete(id))),
  };

  copy = () => ({ vault: this.vault, records: this.records.copy() });
  /** The records and Now of an older copy. The vault itself stays the newest, unless the whole server is that old (`all`). */
  restore({ vault, records }: ReturnType<FakeAccount['copy']>, { all = false } = {}) {
    if (all) this.vault = vault;
    this.records.restore(records);
    if (this.vault) this.records.keyNumber = this.vault.keyNumber;
    this.next = this.last = null;
  }
}
