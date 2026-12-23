import { BOX_SIZES } from '@/vault/format';
import { fromBase64 } from '@/vault/bytes';
import { CursorAhead, type VaultNow, type VaultRecord, type VaultServer } from '../sync';

/**
 * The part of `/v2` the syncing uses, as routines-goals/ENCRYPTION.md
 * describes it. `rows` and `now` are what a stolen copy of the database holds.
 */
export interface OlderCopies {
  /** From before the last replacement, and what that was at the last seventh daily request. */
  last?: string;
  seventh?: string;
  /** What a line replaced. */
  lines: Map<number, string>;
  /** The line that was in force when the two above were made. Copies go with their line, but for the two newest. */
  line?: number;
}
const ROUND = 1000;
const roundAfter = (revision: number) => (Math.floor(revision / ROUND) + 1) * ROUND;

export class FakeVault {
  rows = new Map<string, VaultRecord>();
  now: VaultNow | null = null;
  revision = 0;
  line = 0;
  readonly older = new Map<string, OlderCopies>();
  /** Nows under an older number that a restored server had, and that were replaced since. */
  nowOlder: { keyNumber: number; box: string }[] = [];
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
    save: async (changes, line) => {
      this.seen.push(JSON.stringify(changes));
      const begins = line !== undefined && line > this.line;
      const revision = begins ? roundAfter(this.revision) : this.revision + 1;
      if (begins) {
        this.line = line;
        const kept = Math.max(...[...this.older.values()].flatMap((o) => [...o.lines.keys(), ...(o.last === undefined ? [] : [o.line!])]));
        for (const [id, o] of this.older) {
          for (const n of o.lines.keys()) if (n < kept) o.lines.delete(n);
          if (o.last !== undefined && o.line! < kept) delete o.last;
          if (o.last === undefined) delete o.seventh;
          if (!o.lines.size && o.last === undefined) this.older.delete(id);
        }
        // The line's records of a restored server go, once there's a Now under the present key
        if (this.now?.keyNumber === this.keyNumber) {
          for (const [id, row] of this.rows) if (row.keyNumber < this.keyNumber) this.rows.delete(id);
          this.nowOlder = [];
        }
      }
      const results = changes.map(({ id, base, keyNumber, box }) => {
        if (!(BOX_SIZES as readonly number[]).includes(fromBase64(box).length) || !/^[\w-]{22}$/.test(id) || keyNumber !== this.keyNumber) throw new Error('422');
        const row = this.rows.get(id);
        if ((row?.revision ?? 0) !== base) return { id, status: 'conflict' as const, ...(row ? { current: row } : null) };
        if (!row && this.rows.size >= this.room) return { id, status: 'full' as const };
        if (row) {
          const copies: OlderCopies = this.older.get(id) ?? { lines: new Map() };
          if (line !== undefined && line === this.line) copies.lines.set(line, row.box);
          else {
            if ((revision % ROUND) % 7 === 0 && copies.last) copies.seventh = copies.last;
            copies.last = row.box;
            copies.line = this.line;
          }
          this.older.set(id, copies);
        }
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
      if (this.now && this.now.keyNumber < keyNumber) this.nowOlder.unshift({ keyNumber: this.now.keyNumber, box: this.now.box });
      this.now = { tag: `t${(this.tags += 1)}`, keyNumber, box };
      return { status: 'saved', tag: this.now.tag, generation: this.generation };
    },
    olderNows: async () => this.nowOlder,
  };
  get size() {
    return this.rows.size;
  }

  /** A new key's boxes take the place of everything, in one step. */
  replaceAll(boxes: Map<string, string>, keyNumber: number, now: string) {
    this.revision = roundAfter(this.revision);
    this.keyNumber = keyNumber;
    this.rows = new Map([...boxes].map(([id, box]) => [id, { id, revision: this.revision, keyNumber, box }]));
    this.now = { tag: `t${(this.tags += 1)}`, keyNumber, box: now };
    this.older.clear();
    this.nowOlder = [];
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
}
