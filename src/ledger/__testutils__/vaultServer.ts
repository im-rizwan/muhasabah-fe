import { BOX_SIZES } from '@/vault/format';
import { fromBase64 } from '@/vault/bytes';
import { CursorAhead, type VaultRecord, type VaultServer } from '../sync';

/** The part of `/v2` the syncing uses, as backend-plan/openapi.yaml describes it. It keeps everything it was ever sent. */
export class FakeVault {
  private rows = new Map<string, VaultRecord>();
  private revision = 0;
  generation = 'g0';
  /** Every request's body, as text: what whoever runs the server could read. */
  readonly seen: string[] = [];
  /** Small, so that going on over several pages is tried too. */
  page = 7;
  room = Infinity;

  constructor(readonly vaultId: string, private readonly now: () => number) {}

  readonly server: VaultServer = {
    read: async (after) => {
      const from = Number(after);
      if (from > this.revision) throw new CursorAhead();
      const newer = [...this.rows.values()].filter((r) => r.revision > from).sort((a, b) => a.revision - b.revision);
      const records = newer.slice(0, this.page);
      return { vaultId: this.vaultId, records, cursor: String(records.at(-1)?.revision ?? this.revision), more: newer.length > records.length, generation: this.generation, serverTime: this.time() };
    },
    save: async (changes) => {
      this.seen.push(JSON.stringify(changes));
      const results = changes.map(({ id, base, keyNumber, box }) => {
        if (!(BOX_SIZES as readonly number[]).includes(fromBase64(box).length) || !/^[\w-]{22}$/.test(id)) throw new Error('422');
        const row = this.rows.get(id);
        if (row && row.revision !== base) return row.box === box ? { id, status: 'saved' as const, revision: row.revision } : { id, status: 'conflict' as const, current: row };
        // What was based on a revision the server doesn't have any more
        if (!row && base) return { id, status: 'conflict' as const };
        if (!row && this.rows.size >= this.room) return { id, status: 'full' as const };
        this.rows.set(id, { id, revision: ++this.revision, keyNumber, box });
        return { id, status: 'saved' as const, revision: this.revision };
      });
      return { results, generation: this.generation, serverTime: this.time() };
    },
  };
  private time = () => new Date(this.now()).toISOString();
  get size() {
    return this.rows.size;
  }

  copy = () => ({ rows: new Map(this.rows), revision: this.revision });
  /** Back to an older copy, as after a disaster: another generation, and revisions well past any it gave out since. */
  restore({ rows, revision }: ReturnType<FakeVault['copy']>) {
    this.rows = new Map(rows);
    // Past anything given out since, by either life of this server
    this.revision = Math.max(this.revision, revision) + 1000;
    this.generation = `g${this.revision}`;
  }
}
