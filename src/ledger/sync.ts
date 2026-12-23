import { sha256 } from '@noble/hashes/sha2';
import { fromBase64, fromBase64Url, toBase64, utf8 } from '@/vault/bytes';
import { belongs, CannotOpen, dayName, idForServer, lockRecord, MOST_IN_A_BOX, openRecord, recordId, type Cipher } from '@/vault/format';
import type { Day } from '@/features/shared/dates';
import { UNSENT, type Change, type Ledger } from './ledger';
import { heldTo, merged, plainText } from './merge';
import { settle } from './settle';

/**
 * Sends what changed on this device, locked, and takes in what changed on the
 * others. It can be stopped anywhere, by the phone, the network or the server,
 * and started again: nothing is forgotten before it has been answered.
 *
 * The rules are in routines-goals/ENCRYPTION.md. In short:
 * - A record from the server is always joined with this device's, never put in
 *   its place. So an old or a wrong answer can't take anything away here.
 * - The cursor moves only with what was read.
 * - A box is kept until it is answered, and sent again just as it was.
 * - Whatever is locked is opened again before it is sent.
 */

/** The keys of one account's vault, as this device holds them. */
export interface VaultKeys<Key = unknown> {
  cipher: Cipher<Key>;
  vaultId: string;
  keyNumber: number;
  records: Key;
  /** The account key before this one, while records locked with it are left. */
  previous?: Key;
  idKey: Uint8Array;
}
export interface VaultRecord {
  id: string;
  revision: number;
  keyNumber: number;
  box: string;
}
export interface VaultPage {
  vaultId: string;
  records: VaultRecord[];
  cursor: string;
  more: boolean;
  generation: string;
  serverTime: string;
}
export interface VaultSaved {
  results: { id: string; status: 'saved' | 'conflict' | 'full'; revision?: number; current?: VaultRecord }[];
  generation: string;
  serverTime: string;
}
/** The two requests the syncing makes. `read` throws `CursorAhead` when the server doesn't know the cursor. */
export interface VaultServer {
  read(after: string): Promise<VaultPage>;
  save(changes: { id: string; base: number; keyNumber: number; box: string }[]): Promise<VaultSaved>;
}
export class CursorAhead extends Error {}
/** The server answered for another vault than the one these keys are for. Nothing was taken in or sent. */
export class OtherVault extends Error {}

export interface SyncResult {
  sent: number;
  received: number;
  /** The account's room on the server is used up. What isn't there yet stays on this device. */
  full: boolean;
  /** Records a newer app made, that this one can't read. */
  newer: number;
  /** Boxes that didn't open. They are left alone, and reported. */
  broken: number;
  /** Boxes with an older version inside than this device has seen. Nothing is lost by them, but it shouldn't happen. */
  older: number;
}

/** What is remembered of one box on the server: the version this device last had in common with it. */
interface Known {
  /** Its revision, 0 when it isn't there. */
  base: number;
  /** The highest counter seen inside it. */
  c: number;
  /** Of the contents that are there. */
  hash: string;
  /** The number of the account key it is locked with. */
  key: number;
  /** Locked and sent, and not answered yet. */
  sent?: { box: string; hash: string; c: number };
}
interface Where {
  cursor: string;
  generation: string;
  vaultId: string;
}

const KNOWN = '~known/';
const WHERE = '~where';
/** Changes in one request, and their size: 1 MB with some room around the boxes. */
const MOST_CHANGES = 250;
const MOST_BYTES = 900_000;
/** A device's clock may be this far ahead before its times are held to the server's. */
const CLOCK_ROOM = 5 * 60_000;
/** Another device's change can come in between a read and a save. More than this many times in a row is no coincidence. */
const MOST_ROUNDS = 20;

const hashOf = (contents: object) => toBase64(sha256(utf8(plainText(contents)))).slice(0, 22);

// ── A record and its boxes ───────────────────────────────────────────────────

/** A day has numbered boxes; everything else is one, under its own name. */
const recordOf = (boxName: string): string => (boxName.startsWith('day/') ? boxName.slice(0, boxName.lastIndexOf('/')) : boxName);
/** Room for the name, the counter and the brackets around the contents. */
const ROOM = MOST_IN_A_BOX - 200;
const bytesOf = (contents: object) => utf8(JSON.stringify(contents)).length;

/** What goes in each of a record's boxes. Joined again they are the record, in whatever order they arrive. */
export function boxesOf(name: string, record: object, room = ROOM): [name: string, contents: object][] {
  if (!name.startsWith('day/')) return [[name, record]];
  const day = name.slice(4) as Day;
  if (bytesOf(record) <= room) return [[dayName(day), record]];
  // The rare day that outgrows its box goes on in the next: its entries one by one, in the order they were made, so every
  // device fills the same boxes with the same things
  const boxes: Record<string, any>[] = [{}];
  let size = 2;
  const add = (cost: number, put: (box: Record<string, any>) => void) => {
    if (size + cost > room) {
      boxes.push({});
      size = 2;
    }
    size += cost;
    put(boxes[boxes.length - 1]!);
  };
  const pieces: { at: number; mark: string; cost: number; put: (box: Record<string, any>) => void }[] = [];
  for (const [key, value] of Object.entries(record)) {
    const around = key.length + 6;
    if (Array.isArray(value)) for (const row of value) pieces.push({ at: row?.at ?? 0, mark: `${key}/${row?.id}`, cost: bytesOf(row) + around, put: (box) => void (box[key] = [...(box[key] ?? []), row]) });
    else if (key === 'ticks' || key === 'gone') for (const [id, v] of Object.entries(value)) pieces.push({ at: 0, mark: `${key}/${id}`, cost: bytesOf({ [id]: v }) + around, put: (box) => void (box[key] = { ...box[key], [id]: v }) });
    else pieces.push({ at: 0, mark: key, cost: bytesOf({ [key]: value }), put: (box) => void (box[key] = value) });
  }
  for (const { cost, put } of pieces.sort((a, b) => a.at - b.at || (a.mark < b.mark ? -1 : 1))) add(cost, put);
  return boxes.map((contents, i) => [dayName(day, i + 1), contents]);
}

// ── One run ──────────────────────────────────────────────────────────────────

export async function sync(ledger: Ledger, keys: VaultKeys, server: VaultServer, now: () => number = Date.now): Promise<SyncResult> {
  const result: SyncResult = { sent: 0, received: 0, full: false, newer: 0, broken: 0, older: 0 };
  const read = <T>(name: string): T | undefined => {
    const json = ledger.aside.get(name);
    return json === undefined ? undefined : (JSON.parse(json) as T);
  };
  const known = (box: string): Known => read<Known>(KNOWN + box) ?? { base: 0, c: 0, hash: '', key: 0 };
  const remember = (box: string, k: Known): Change => ({ name: KNOWN + box, json: JSON.stringify(k) });
  const unsent = (name: string): Change => ({ name: UNSENT + name, json: '1' });

  let where = read<Where>(WHERE);
  /** How far this device's clock is ahead of the server's. */
  let ahead = 0;

  /** Opens one from the server. Null when there's nothing in it for this app, which leaves it as it is. */
  const opened = async (r: VaultRecord): Promise<{ name: string; c: number; contents: object } | null> => {
    const id = fromBase64Url(r.id);
    const key = r.keyNumber === keys.keyNumber ? keys.records : keys.previous;
    try {
      if (!key) throw new CannotOpen(r.keyNumber > keys.keyNumber ? 'newer' : 'broken');
      const sealed = await openRecord(keys.cipher, key, { vaultId: keys.vaultId, id, keyNumber: r.keyNumber }, fromBase64(r.box));
      if (!belongs(keys.idKey, id, sealed) || !sealed.d) throw new CannotOpen('broken');
      return { name: sealed.n, c: sealed.c, contents: sealed.d };
    } catch (error) {
      if (!(error instanceof CannotOpen)) throw error;
      result[error.why === 'newer' ? 'newer' : 'broken'] += 1;
      return null;
    }
  };

  /** Joins records from the server with this device's, and keeps them with what is known of their boxes, in one piece. */
  const takeIn = (records: VaultRecord[], beside: Change[] = []) =>
    ledger.turn(async () => {
      const changes = new Map<string, Change>();
      const days = new Set<Day>();
      const change = (c: Change) => void changes.set(c.name, c);
      for (const r of records) {
        const from = await opened(r);
        if (!from) continue;
        const { name: box, c, contents } = from;
        const was = known(box);
        if (c < was.c) result.older += 1;
        change(remember(box, { ...was, base: Math.max(r.revision, was.base), c: Math.max(c, was.c), hash: hashOf(contents), key: r.keyNumber }));
        const name = recordOf(box);
        if (!ledger.knows(name)) {
          // Of a kind only a newer app knows: kept as it is, for when this app is that new
          change({ name, json: JSON.stringify(contents) });
          continue;
        }
        const mine = ledger.record(name);
        const joined = mine ? merged(mine, contents) : contents;
        // This device has something the server hasn't. Whether that is so for every box of a day is seen when they are locked
        if (mine && plainText(joined) !== plainText(contents)) change(unsent(name));
        if (mine && plainText(joined) === plainText(mine)) continue;
        ledger.receive(name, joined);
        change({ name, json: JSON.stringify(joined) });
        result.received += 1;
        if (name.startsWith('day/')) days.add(name.slice(4) as Day);
      }
      if (records.length) settle(ledger, days);
      // What settling changed is a change of this device's, and is kept as one
      for (const name of ledger.changedNames()) changes.delete(name);
      await ledger.save([...changes.values(), ...beside]);
    });

  /**
   * Starts from nothing: another vault, or a server that was restored from an
   * older copy. Everything this device has is looked at again after reading,
   * and what is missing there is sent back.
   */
  const startOver = (generation: string) =>
    ledger.turn(async () => {
      where = { cursor: '0', generation, vaultId: keys.vaultId };
      const boxes = [...ledger.aside.keys()].filter((name) => name.startsWith(KNOWN)).map((name) => name.slice(KNOWN.length));
      await ledger.save([...boxes.map((box) => remember(box, { base: 0, c: known(box).c, hash: '', key: 0 })), ...ledger.names().map(unsent), { name: WHERE, json: JSON.stringify(where) }]);
    });

  const pull = async (): Promise<void> => {
    if (where?.vaultId !== keys.vaultId) await startOver('');
    for (;;) {
      let page: VaultPage;
      try {
        page = await server.read(where!.cursor);
      } catch (error) {
        if (!(error instanceof CursorAhead) || where!.cursor === '0') throw error;
        await startOver('');
        continue;
      }
      if (page.vaultId !== keys.vaultId) throw new OtherVault();
      ahead = now() - Date.parse(page.serverTime);
      if (where!.generation && page.generation !== where!.generation) {
        const fromTheStart = where!.cursor === '0';
        await startOver(page.generation);
        if (!fromTheStart) continue;
      }
      where = { ...where!, generation: page.generation, cursor: page.cursor };
      await takeIn(page.records, [{ name: WHERE, json: JSON.stringify(where) }]);
      if (!page.more) return;
    }
  };

  /** Locks what changed, as it stands now. What turns out to be there already is only marked so. */
  const locked = () =>
    ledger.turn(async () => {
      const waiting: { box: string; id: string; base: number; text: string }[] = [];
      const changes: Change[] = [];
      let size = 0;
      for (const mark of [...ledger.aside.keys()].filter((name) => name.startsWith(UNSENT))) {
        const name = mark.slice(UNSENT.length);
        let record = ledger.record(name);
        if (record && ahead > CLOCK_ROOM) {
          const held = heldTo(record, now() - ahead + CLOCK_ROOM);
          if (held !== record) {
            ledger.receive(name, held);
            changes.push({ name, json: JSON.stringify(held) });
            record = held;
          }
        }
        let left = 0;
        for (const [box, contents] of record ? boxesOf(name, record) : []) {
          const k = known(box);
          const hash = hashOf(contents);
          if (k.base && k.hash === hash && k.key === keys.keyNumber) continue;
          left += 1;
          if (waiting.length >= MOST_CHANGES || size >= MOST_BYTES) continue;
          const id = recordId(keys.idKey, box);
          let { sent } = k;
          if (!sent || sent.hash !== hash) {
            const place = { vaultId: keys.vaultId, id, keyNumber: keys.keyNumber };
            const c = k.c + 1;
            const bytes = await lockRecord(keys.cipher, keys.records, place, { n: box, c, d: contents as Record<string, unknown> });
            // One that nobody can open again must never leave the device
            const back = await openRecord(keys.cipher, keys.records, place, bytes);
            if (plainText(back.d) !== plainText(contents)) throw new Error('A record came out of its box changed');
            sent = { box: toBase64(bytes), hash, c };
            changes.push(remember(box, { ...k, sent }));
          }
          waiting.push({ box, id: idForServer(id), base: k.base, text: sent.box });
          size += sent.box.length;
        }
        if (!left) changes.push({ name: mark, json: null });
      }
      await ledger.save(changes);
      return waiting;
    });

  const push = async (): Promise<'done' | 'more' | 'read first'> => {
    const waiting = await locked();
    if (!waiting.length) return 'done';
    const answer = await server.save(waiting.map(({ id, base, text }) => ({ id, base, keyNumber: keys.keyNumber, box: text })));
    // Restored in between: nothing it says about revisions counts until everything is read again
    if (answer.generation !== where!.generation) return 'read first';
    const byId = new Map(waiting.map((w) => [w.id, w]));
    const conflicts: VaultRecord[] = [];
    let missed = false;
    await ledger.turn(async () => {
      const changes: Change[] = [];
      for (const r of answer.results) {
        const w = byId.get(r.id);
        if (!w) continue;
        if (r.status === 'saved') {
          const { sent, ...k } = known(w.box);
          changes.push(remember(w.box, { ...k, base: r.revision!, c: sent!.c, hash: sent!.hash, key: keys.keyNumber }));
          result.sent += 1;
        } else if (r.status === 'full') result.full = true;
        else if (r.current) conflicts.push(r.current);
        else missed = true;
      }
      await ledger.save(changes);
    });
    if (conflicts.length) await takeIn(conflicts);
    return missed ? 'read first' : result.full ? 'done' : 'more';
  };

  await pull();
  for (let round = 0; round < MOST_ROUNDS; round++) {
    const sent = result.sent;
    const outcome = await push();
    if (outcome === 'done') return result;
    if (outcome === 'read first') await pull();
    // Only rounds that got nothing through count
    if (result.sent > sent) round = -1;
  }
  throw new Error('The records kept changing on the server');
}
