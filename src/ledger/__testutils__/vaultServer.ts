import { BOX_SIZES } from '@/vault/format';
import { fromBase64 } from '@/vault/bytes';
import { CursorAhead, type VaultNow, type VaultRecord, type VaultServer } from '../sync';

/**
 * The part of `/v2` the syncing uses, as routines-goals/ENCRYPTION.md
 * describes it. `rows` and `now` are what a stolen copy of the database holds.
 */
export class FakeVault {
  rows = new Map<string, VaultRecord>();
  now: VaultNow | null = null;
  private revision = 0;
  private tags = 0;
  generation = 'g0';
  keyNumber = 1;
  /** Every request's body, as text: what whoever runs the server could read. */
  readonly seen: string[] = [];
  /** Revisions in one page: small, so that going on over several is tried too. */
  page = 2;
  room = Infinity;

  constructor(readonly vaultId: string) {}

  readonly server: VaultServer = {
    read: async (after, nowTag) => {
      const from = Number(after);
      if (from > this.revision) throw new CursorAhead();
      const newer = [...this.rows.values()].filter((r) => r.revision > from).sort((a, b) => a.revision - b.revision);
      // Never part of a revision: the cursor couldn't say where to go on
      const last = [...new Set(newer.map((r) => r.revision))].slice(0, this.page).at(-1) ?? this.revision;
      const records = newer.filter((r) => r.revision <= last);
      const more = newer.length > records.length;
      const now = this.now && this.now.tag === nowTag ? { tag: nowTag } : this.now;
      return { vaultId: this.vaultId, keyNumber: this.keyNumber, records, cursor: String(last), more, ...(more ? null : { now }), generation: this.generation };
    },
    save: async (changes) => {
      this.seen.push(JSON.stringify(changes));
      const revision = this.revision + 1;
      const results = changes.map(({ id, base, keyNumber, box }) => {
        if (!(BOX_SIZES as readonly number[]).includes(fromBase64(box).length) || !/^[\w-]{22}$/.test(id) || keyNumber !== this.keyNumber) throw new Error('422');
        const row = this.rows.get(id);
        if ((row?.revision ?? 0) !== base) return { id, status: 'conflict' as const, ...(row ? { current: row } : null) };
        if (!row && this.rows.size >= this.room) return { id, status: 'full' as const };
        this.rows.set(id, { id, revision, keyNumber, box });
        this.revision = revision;
        return { id, status: 'saved' as const };
      });
      return { revision, results, generation: this.generation };
    },
    saveNow: async ({ base, keyNumber, box }) => {
      this.seen.push(JSON.stringify({ base, keyNumber, box }));
      if (keyNumber !== this.keyNumber) throw new Error('422');
      if ((this.now?.tag ?? null) !== base) return { status: 'conflict', generation: this.generation };
      this.now = { tag: `t${(this.tags += 1)}`, keyNumber, box };
      return { status: 'saved', tag: this.now.tag, generation: this.generation };
    },
  };
  get size() {
    return this.rows.size;
  }

  copy = () => ({ rows: new Map(this.rows), now: this.now, revision: this.revision, keyNumber: this.keyNumber });
  /** Back to an older copy, as after a disaster: another generation, and revisions well past any it gave out since. */
  restore({ rows, now, revision, keyNumber }: ReturnType<FakeVault['copy']>) {
    this.rows = new Map(rows);
    this.now = now;
    this.keyNumber = keyNumber;
    this.revision = Math.max(this.revision, revision) + 1000;
    this.generation = `g${this.revision}`;
  }
  /** A key change begins: only the new number is taken from now on. */
  turnKey(keyNumber: number) {
    this.keyNumber = keyNumber;
  }
  /** And ends: what is still locked with the old one goes. */
  endTurn() {
    for (const [id, row] of this.rows) if (row.keyNumber !== this.keyNumber) this.rows.delete(id);
  }
}
