import type { VaultApi, VaultState, VaultWrite, Waits } from '@/api/vault';
import { FakeVault } from '@/ledger/__testutils__/vaultServer';
import { fromBase64 } from '../bytes';
import { tokenHash } from '../format';

export class Refused extends Error {
  constructor(readonly code: string, readonly details?: Record<string, unknown>) {
    super(code);
  }
}

/** The whole of an account's vault on the server, as ENCRYPTION.md describes it. `lose` drops the next answer. */
export class FakeAccount {
  vault: (VaultWrite & { version: number }) | null = null;
  erased: string | null = null;
  records = new FakeVault('');
  readonly transfers = new Map<string, string>();
  /** Everything that was ever sent, as text. */
  readonly seen: string[] = [];
  lose: 'before' | 'after' | null = null;
  /** Nothing about records gets through. */
  offline = false;
  /** With a password: some things ask for it first. */
  password: string | null = null;
  private confirmed = false;
  waits: Waits = { removalDue: null, emailChangeDue: null };

  private async asked<T>(what: string, body: unknown, work: () => T): Promise<T> {
    this.seen.push(JSON.stringify([what, body]));
    const lose = this.lose;
    this.lose = null;
    if (lose === 'before') throw new Refused('NETWORK_ERROR');
    const answer = work();
    if (lose === 'after') throw new Refused('NETWORK_ERROR');
    return JSON.parse(JSON.stringify(answer ?? null)) as T;
  }
  private through() {
    if (this.offline) throw new Refused('NETWORK_ERROR');
  }
  private asks() {
    if (this.password !== null && !this.confirmed) throw new Refused('CONFIRM_PASSWORD');
  }
  private known(token: string | undefined) {
    if (!token || !this.vault || tokenHash(fromBase64(token)) !== this.vault.writeTokenHash) throw new Refused('WRITE_TOKEN_REFUSED');
  }
  private state = (): VaultState => {
    const { writeTokenHash: _hash, replaces: _replaces, leaving: _leaving, ...rest } = this.vault!;
    return { ...rest, removalDue: null, generation: this.records.generation };
  };

  readonly api: VaultApi = {
    read: () => this.asked('GET /vault', null, () => (this.vault ? this.state() : { erased: this.erased })),
    write: (vault, token) =>
      this.asked('PUT /vault', vault, () => {
        if (!this.vault) {
          if (vault.replaces !== null) throw new Refused('VAULT_NOT_FOUND');
          this.vault = { ...vault, version: 1 };
          const { generation } = this.records;
          this.records = Object.assign(new FakeVault(vault.vaultId), { generation, keyNumber: vault.keyNumber });
          return this.state();
        }
        if (vault.replaces === null) throw new Refused('VAULT_EXISTS');
        this.known(token);
        if (vault.previousWrap || vault.recoveryWrap !== this.vault.recoveryWrap) this.asks();
        if (vault.replaces !== this.vault.version || vault.vaultId !== this.vault.vaultId) throw new Refused('VAULT_CHANGED');
        if (vault.keyNumber < this.vault.keyNumber) throw new Refused('VAULT_CHANGED');
        if (vault.keyNumber > this.vault.keyNumber && this.vault.previousWrap) throw new Refused('KEY_CHANGE_UNFINISHED');
        if (this.vault.previousWrap && !vault.previousWrap) {
          const all = [...this.records.rows.values()];
          const before = all.filter((r) => r.keyNumber < vault.keyNumber).length;
          const there = all.length - before;
          // Only a net under the app, which knows what it could open
          if (there + (vault.leaving ?? 0) < before) throw new Refused('OLD_KEY_IN_USE', { before, there });
          this.records.endTurn();
        }
        this.vault = { ...vault, version: this.vault.version + 1 };
        this.records.keyNumber = vault.keyNumber;
        return this.state();
      }),
    remove: (token) =>
      this.asked('POST /vault/removal', null, () => {
        if (!token) {
          this.waits = { removalDue: '2027-01-06T10:00:00.000Z', kind: 'vault', emailChangeDue: null };
          return { removalDue: this.waits.removalDue! };
        }
        this.known(token);
        this.asks();
        this.vault = null;
        this.erased = '2026-12-23T00:00:00.000Z';
        return null;
      }),
    confirm: (password) =>
      this.asked('POST /confirm', null, () => {
        if (password !== this.password) throw new Refused('INVALID_PASSWORD');
        this.confirmed = true;
      }),
    waits: (vaultId, token) =>
      this.asked('GET /vault/removal', null, () => {
        if (this.vault?.vaultId !== vaultId) throw new Refused('WRITE_TOKEN_REFUSED');
        this.known(token);
        return this.waits;
      }),
    stop: (vaultId, token) =>
      this.asked('DELETE /vault/removal', null, () => {
        if (this.vault?.vaultId !== vaultId) throw new Refused('WRITE_TOKEN_REFUSED');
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
    records: (token) => ({
      read: async (after, now) => {
        this.through();
        return this.records.server.read(after, now);
      },
      save: async (changes) => {
        this.through();
        this.known(token);
        this.seen.push(JSON.stringify(changes));
        return this.records.server.save(changes);
      },
      saveNow: async (now) => {
        this.through();
        this.known(token);
        this.seen.push(JSON.stringify(now));
        return this.records.server.saveNow(now);
      },
    }),
  };

  copy = () => ({ vault: this.vault, records: this.records.copy() });
  restore({ vault, records }: ReturnType<FakeAccount['copy']>) {
    this.vault = vault;
    this.records.restore(records);
  }
}
