import { sha256 } from '@noble/hashes/sha2';
import { addDays } from '@/features/rhythm/dates';
import type { Day } from '@/features/shared/dates';
import { fromBase64, fromBase64Url, sameBytes, toBase64, utf8 } from '@/vault/bytes';
import { BOX_SIZES, CannotOpen, dayName, idForServer, lockRecord, MOST_IN_A_BOX, openRecord, recordId, sizeFor, type BoxSize, type Cipher, type Sealed } from '@/vault/format';
import { STRANGE, UNSETTLED, type Change, type Ledger } from './ledger';
import { merged, plainText } from './merge';
import { settle } from './settle';

/**
 * Sends what changed on this device, locked, and takes in what changed on the
 * others. It can be stopped anywhere, by the phone, the network or the server,
 * and started again: nothing is forgotten before it is known to be there.
 *
 * What is on the server says nothing about what a person logged, and neither
 * does when or how often it was put there (routines-goals/ENCRYPTION.md, "What
 * a stolen copy shows"):
 *
 * - Every change goes at once into one box, **now**, which is replaced each
 *   time. It leaves no trace of how often.
 * - Once a day, on the first run of a new day, everything in it moves to the
 *   records it belongs to. The same days are written each time, changed or
 *   not, all with one revision, and in boxes as large as their neighbours'.
 *
 * What comes from the server is always joined with what is here, never put in
 * its place. So an old or a wrong answer can't take anything away.
 */

interface KeyPair<Key> {
  records: Key;
  ids: Key;
}
/** The keys of one account's vault, as this device holds them. */
export interface VaultKeys<Key = unknown> extends KeyPair<Key> {
  cipher: Cipher<Key>;
  vaultId: string;
  keyNumber: number;
  /** Those before these, only while a key change is under way. */
  previous?: KeyPair<Key>;
}
export interface VaultRecord {
  id: string;
  revision: number;
  keyNumber: number;
  box: string;
}
/** The box with today's changes. The tag is random, and new every time. */
export interface VaultNow {
  tag: string;
  keyNumber: number;
  box: string;
}
export interface VaultPage {
  vaultId: string;
  keyNumber: number;
  records: VaultRecord[];
  cursor: string;
  more: boolean;
  /** With the last page. Only its tag when it is the one that was asked about; null before the first. */
  now?: VaultNow | { tag: string } | null;
  generation: string;
}
export interface VaultSaved {
  /** One for the whole request. Null when every box was there already. */
  revision: number | null;
  results: { id: string; status: 'saved' | 'conflict' | 'full'; revision?: number; current?: VaultRecord }[];
  generation: string;
}
/** On a conflict the app reads again, and gets the present one there. */
export type NowSaved = { status: 'saved'; tag: string; generation: string } | { status: 'conflict'; generation: string };
export interface RowChange {
  id: string;
  base: number;
  keyNumber: number;
  box: string;
}
/** The three requests the syncing makes. `read` throws `CursorAhead` when the server doesn't know the cursor. */
export interface VaultServer {
  read(after: string, nowTag: string | null): Promise<VaultPage>;
  save(changes: RowChange[]): Promise<VaultSaved>;
  saveNow(now: { base: string | null; keyNumber: number; box: string }): Promise<NowSaved>;
}
export class CursorAhead extends Error {}
/** The server answered for another vault than the one these keys are for. Nothing was taken in or sent. */
export class OtherVault extends Error {}
/** The vault has a newer key than this device. It has to get that one first. */
export class NewerKey extends Error {}
/**
 * The vault has an older key than this device: an old copy, by accident or on
 * purpose. Nothing is sent, because whoever has the old key could read it.
 */
export class OlderKey extends Error {}

export interface SyncResult {
  /** Boxes sent, and records that changed here by what came in. */
  sent: number;
  received: number;
  /** The account's room on the server is used up. What isn't there yet stays on this device. */
  full: boolean;
  /** Records a newer app made, that this one can't read. */
  newer: number;
  /** Boxes that didn't open. */
  broken: number;
  /** Boxes with an older key that nobody could open, now or before: gone for good when a key change ends. */
  damaged: number;
  /** Boxes older than what this device has seen, or another of the same age. Nothing is lost by them, but no honest server has them, except after a restore. */
  older: number;
  /** Records locked with a key that was replaced. They were not taken in. */
  retired: number;
  /** The server has other records than the last device to tidy up saw there. Only worth a word when it stays so. */
  gaps: boolean;
}

/** What is remembered of one box on the server: the version this device last had in common with it. */
interface Known {
  /** Its revision, 0 when it isn't there. */
  base: number;
  /** The counter inside it. */
  c: number;
  /** Of the contents that are there. */
  hash: string;
  /** The number of the account key it is locked with. */
  key: number;
  /** Of a day's first box: how many there are. */
  p?: number;
}
interface Where {
  cursor: string;
  generation: string;
  vaultId: string;
  key: number;
  /** What the box with today's changes held when this device last read or wrote it. */
  now: { tag: string | null; c: number; hash: string; key: number; names: Record<string, string> };
  /** The day the records were last put in order, and the first day there ever was. */
  since: Day | null;
  first: Day | null;
}
/** What is in the box with today's changes. */
interface Now {
  since: Day;
  first: Day;
  /** How many boxes there are besides this one, and what they are, so that a new device notices when some are held back. */
  rows: { count: number; hash: string };
  records: Record<string, object>;
}

/**
 * Every so many days all the days since the last time are written once more, in
 * one request. Until then their revisions tell on which days the app was
 * opened, and someone may well open it less on days they don't pray. After it
 * they all have the same one. So a copy of the server shows some weeks of that
 * at most, not years.
 */
export const SWEEP_DAYS = 28;

const KNOWN = '~known/';
/** A box on the server that didn't open, by its id. */
const DAMAGED = '~damaged/';
const WHERE = '~where';
const NOW = 'now/me';
/** Written again each day, changed or not: this many days back, and the record that says when someone was excused. */
export const DAYS_AGAIN = 8;
export const ALWAYS_AGAIN = ['calendar/me'];
/** A day's box is never smaller than the largest of this many days up to it. */
const NEIGHBOURS = 60;
/** After a long time away, days that were missed get a box too, up to this many. */
const MOST_MISSED = 62;
/** Never in the smallest box. Today's changes would show how many there are, and the calendar would outgrow it only for some people. */
const ROOMY: BoxSize = 16384;
/** Changes in one request, and their size: 1 MB with some room around the boxes. */
const MOST_CHANGES = 250;
const MOST_BYTES = 900_000;
/** Another device's change can come in between a read and a save. More than this many times in a row is no coincidence. */
const MOST_ROUNDS = 20;

/** Days since 1970, and back. */
const numberOf = (day: Day) => Date.parse(`${day}T00:00:00Z`) / 86_400_000;
/** The last day of writing everything once more, up to this one. Not the same day for everybody, and it never moves. */
export function sweepBefore(vaultId: string, day: Day): Day {
  const n = numberOf(day);
  const [a, b] = sha256(utf8(vaultId.toLowerCase()));
  return addDays(day, -((((n - (a! * 256 + b!)) % SWEEP_DAYS) + SWEEP_DAYS) % SWEEP_DAYS));
}
const hashOf = (contents: unknown) => toBase64(sha256(utf8(plainText(contents)))).slice(0, 22);
const kindOf = (name: string) => name.slice(0, name.indexOf('/'));

// ── A record and its boxes ───────────────────────────────────────────────────

/** A day has numbered boxes; everything else is one, under its own name. */
const recordOf = (boxName: string): string => (boxName.startsWith('day/') ? boxName.slice(0, boxName.lastIndexOf('/')) : boxName);
/** Room for the name, the counter and the brackets around the contents. */
const AROUND = 200;
const ROOM = MOST_IN_A_BOX - AROUND;
const bytesOf = (contents: object) => utf8(JSON.stringify(contents)).length;

/** What goes in each of a record's boxes. Joined again they are the record, in whatever order they arrive. */
export function boxesOf(name: string, record: object, room = ROOM): [name: string, contents: object][] {
  if (!name.startsWith('day/')) return [[name, record]];
  const day = name.slice(4) as Day;
  if (bytesOf(record) <= room) return [[dayName(day), record]];
  // The rare day that outgrows its box goes on in the next: its entries one by one, in the order they were made, so
  // every device fills the same boxes with the same things. One that filled them differently does no harm: all are joined
  const boxes: Record<string, any>[] = [{}];
  let size = 2;
  const pieces: { at: number; mark: string; cost: number; put: (box: Record<string, any>) => void }[] = [];
  for (const [key, value] of Object.entries(record)) {
    const around = key.length + 6;
    if (Array.isArray(value)) for (const row of value) pieces.push({ at: row?.at ?? 0, mark: `${key}/${row?.id}`, cost: bytesOf(row) + around, put: (box) => void (box[key] = [...(box[key] ?? []), row]) });
    else if (key === 'ticks' || key === 'gone') for (const [id, v] of Object.entries(value)) pieces.push({ at: 0, mark: `${key}/${id}`, cost: bytesOf({ [id]: v }) + around, put: (box) => void (box[key] = { ...box[key], [id]: v }) });
    else pieces.push({ at: 0, mark: key, cost: bytesOf({ [key]: value }), put: (box) => void (box[key] = value) });
  }
  for (const { cost, put } of pieces.sort((a, b) => a.at - b.at || (a.mark < b.mark ? -1 : 1))) {
    if (size + cost > room) {
      boxes.push({});
      size = 2;
    }
    size += cost;
    put(boxes[boxes.length - 1]!);
  }
  return boxes.map((contents, i) => [dayName(day, i + 1), contents]);
}

/** A quiet day in a smaller box than the busy ones around it would stand out. */
function boxSizeOf(ledger: Ledger, name: string): BoxSize {
  if (ALWAYS_AGAIN.includes(name)) return ROOMY;
  if (!name.startsWith('day/')) return BOX_SIZES[0];
  const day = name.slice(4) as Day;
  let size: BoxSize = BOX_SIZES[0];
  for (let back = 0; back < NEIGHBOURS; back++) {
    const record = ledger.record(`day/${addDays(day, -back)}`);
    if (record) size = sizeFor(bytesOf(record) + AROUND, size) ?? BOX_SIZES[2];
  }
  return size;
}

// ── One run ──────────────────────────────────────────────────────────────────

const read = <T>(ledger: Ledger, name: string): T | undefined => {
  const json = ledger.aside.get(name);
  return json === undefined ? undefined : (JSON.parse(json) as T);
};
const unsettled = (ledger: Ledger): string[] => [...ledger.aside.keys()].filter((name) => name.startsWith(UNSETTLED)).map((name) => name.slice(UNSETTLED.length));

/** Records with a change that has not reached the server yet, in any form. */
export function waiting(ledger: Ledger): string[] {
  const there = read<Where>(ledger, WHERE)?.now.names ?? {};
  return unsettled(ledger).filter((name) => there[name] !== hashOf(ledger.record(name)));
}

export async function sync(ledger: Ledger, keys: VaultKeys, server: VaultServer, today: () => Day): Promise<SyncResult> {
  const result: SyncResult = { sent: 0, received: 0, full: false, newer: 0, broken: 0, damaged: 0, older: 0, retired: 0, gaps: false };
  const { cipher, vaultId, keyNumber } = keys;
  const known = (box: string): Known => {
    const k = read<Known>(ledger, KNOWN + box);
    // A box locked with an earlier key is another box
    return k?.key === keyNumber ? k : { base: 0, c: 0, hash: '', key: keyNumber };
  };
  const remember = (box: string, k: Known): Change => ({ name: KNOWN + box, json: JSON.stringify(k) });
  const mark = (name: string): Change => ({ name: UNSETTLED + name, json: '1' });
  const placeOf = (id: Uint8Array, number = keyNumber) => ({ vaultId, id, keyNumber: number });
  const nowhere = (): Where['now'] => ({ tag: null, c: 0, hash: '', key: keyNumber, names: {} });
  let where = read<Where>(ledger, WHERE);
  const kept = (): Change => ({ name: WHERE, json: JSON.stringify(where) });
  /** Made by a newer app: not this one's to write over. */
  const leave = new Set<string>();

  /** Opens a box, whichever of the two keys it was locked with. Null when there's nothing in it for this app. */
  const opened = async (id: Uint8Array | null, number: number, box: string): Promise<Sealed | null> => {
    if (number > keyNumber) throw new NewerKey();
    const pair = number === keyNumber ? keys : keys.previous;
    if (!pair) {
      // The key was replaced because someone else may have it, so they can have made this too
      result.retired += 1;
      return null;
    }
    try {
      const sealed = await openRecord(cipher, pair, placeOf(id ?? (await recordId(cipher, pair.ids, NOW)), number), fromBase64(box));
      if (id && sealed.n === NOW) {
        // The box with today's changes, given out as a record: no honest server does
        result.broken += 1;
        return null;
      }
      return sealed;
    } catch (error) {
      if (!(error instanceof CannotOpen)) throw error;
      result[error.why === 'newer' ? 'newer' : 'broken'] += 1;
      if (error.why === 'newer' && id) leave.add(idForServer(id));
      return null;
    }
  };

  /** Joins contents with this device's record of that name. Gives what has to be kept, and whether the two differed. */
  const join = (name: string, contents: object, days: Set<Day>): Change[] => {
    const mine = ledger.record(name);
    const nothing = !mine && !Object.keys(contents).length;
    const joined = mine ? merged(mine, contents) : contents;
    if (nothing || (mine && plainText(joined) === plainText(mine))) return [];
    result.received += 1;
    if (!ledger.knows(name)) return [{ name: STRANGE + name, json: JSON.stringify(joined) }];
    ledger.receive(name, joined);
    if (kindOf(name) === 'day') days.add(name.slice(4) as Day);
    return [{ name, json: JSON.stringify(joined) }];
  };
  /** Puts right what two devices did that isn't allowed together, and keeps everything in one piece. */
  const finish = async (changes: Change[], days: Set<Day>) => {
    if (changes.length) settle(ledger, days);
    // What settling changed is a change of this device's, and `save` keeps that version
    const again = new Set(ledger.changedNames());
    await ledger.save(changes.filter((c) => !again.has(c.name)));
  };

  /** Records from the server. `asked` says which box an id is, for those this device tried to save. */
  const takeIn = (records: VaultRecord[], beside: () => Change[] = () => [], asked?: Map<string, string>) =>
    ledger.turn(async () => {
      const changes: Change[] = [];
      const days = new Set<Day>();
      for (const r of records) {
        const damaged = result.broken;
        const sealed = await opened(fromBase64Url(r.id), r.keyNumber, r.box);
        if (result.broken > damaged) changes.push({ name: DAMAGED + r.id, json: String(r.keyNumber) });
        else if (ledger.aside.has(DAMAGED + r.id)) changes.push({ name: DAMAGED + r.id, json: null });
        if (!sealed) {
          // One that nobody can open is written over with what is here; the server keeps the old one for a while
          const box = asked?.get(r.id);
          if (box && !leave.has(r.id)) changes.push(remember(box, { ...known(box), base: r.revision, hash: '' }));
          continue;
        }
        const { n: box, c, d: contents } = sealed;
        const hash = hashOf(contents);
        if (r.keyNumber === keyNumber) {
          const was = known(box);
          if (c < was.c || (c === was.c && was.hash && hash !== was.hash)) result.older += 1;
          changes.push(remember(box, { base: Math.max(r.revision, was.base), c: Math.max(c, was.c), hash, key: keyNumber, ...(sealed.p ? { p: sealed.p } : null) }));
        }
        const name = recordOf(box);
        changes.push(...join(name, contents, days));
        const mine = ledger.record(name);
        // Whether something is still missing there is seen when it is locked
        if (r.keyNumber !== keyNumber || (mine && hashOf(mine) !== hash)) changes.push(mark(name));
      }
      await finish([...changes, ...beside()], days);
    });

  /** The box with today's changes, as another device left it. */
  const takeNow = (now: VaultNow | null) =>
    ledger.turn(async () => {
      if (!now) {
        // Records, and nothing that says what they are: something is held back
        if (rowsNow().count) result.gaps = true;
        where = { ...where!, now: nowhere() };
        return ledger.save([kept()]);
      }
      const sealed = await opened(null, now.keyNumber, now.box);
      const days = new Set<Day>();
      const changes: Change[] = [];
      let names: Record<string, string> = {};
      if (sealed && sealed.n === NOW) {
        const { since, first, rows, records } = sealed.d as unknown as Now;
        if (now.keyNumber === keyNumber && sealed.c < where!.now.c) result.older += 1;
        for (const [name, contents] of Object.entries(records)) {
          changes.push(...join(name, contents, days), mark(name));
          names[name] = hashOf(contents);
        }
        where = {
          ...where!,
          // A device whose clock is far ahead doesn't decide when the next day begins
          since: [where!.since ?? since, since].filter((d) => d <= addDays(today(), 1)).sort().at(-1) ?? today(),
          first: !where!.first || first < where!.first ? first : where!.first,
        };
        result.gaps = now.keyNumber === keyNumber && plainText(rows) !== plainText(rowsNow());
      } else names = {};
      where = { ...where!, now: { tag: now.tag, c: Math.max(sealed?.c ?? 0, where!.now.c), hash: sealed && now.keyNumber === keyNumber ? hashOf(sealed.d) : '', key: now.keyNumber, names } };
      changes.push(kept());
      await finish(changes, days);
    });

  /** A long day's first box says how many there are, and one of them never came. */
  const partMissing = (): boolean =>
    [...ledger.aside.keys()].some((name) => {
      if (!name.startsWith(`${KNOWN}day/`) || !name.endsWith('/1')) return false;
      const first = name.slice(KNOWN.length);
      const parts = known(first).p ?? 1;
      for (let part = 2; part <= parts; part++) if (!known(first.slice(0, -1) + part).base) return true;
      return false;
    });

  /** Every box this device knows to be there, in a few letters. */
  const rowsNow = (): Now['rows'] => {
    const all: string[] = [];
    for (const [name, json] of ledger.aside) {
      if (!name.startsWith(KNOWN)) continue;
      const k = JSON.parse(json) as Known;
      if (k.key === keyNumber && k.base) all.push(`${name.slice(KNOWN.length)}:${k.c}`);
    }
    return { count: all.length, hash: hashOf(all.sort()) };
  };

  /**
   * Starts from nothing: another vault or key, or a server that was restored
   * from an older copy. Everything this device has is looked at again after
   * reading, and what is missing there is sent back.
   */
  const startOver = (generation: string) =>
    ledger.turn(async () => {
      where = { cursor: '0', generation, vaultId, key: keyNumber, now: nowhere(), since: where?.since ?? null, first: where?.first ?? null };
      const boxes = [...ledger.aside.keys()].filter((name) => name.startsWith(KNOWN) || name.startsWith(DAMAGED));
      await ledger.save([...boxes.map((name) => ({ name, json: null })), ...ledger.names().map(mark), kept()]);
    });

  const pull = async (): Promise<void> => {
    if (where?.vaultId !== vaultId || where.key !== keyNumber) await startOver('');
    for (;;) {
      let page: VaultPage;
      try {
        page = await server.read(where!.cursor, where!.now.tag);
      } catch (error) {
        if (!(error instanceof CursorAhead) || where!.cursor === '0') throw error;
        await startOver('');
        continue;
      }
      if (page.vaultId !== vaultId) throw new OtherVault();
      if (page.keyNumber < keyNumber) throw new OlderKey();
      if (page.keyNumber > keyNumber) throw new NewerKey();
      if (where!.generation && page.generation !== where!.generation) {
        const fromTheStart = where!.cursor === '0' && !where!.now.tag;
        await startOver(page.generation);
        if (!fromTheStart) continue;
      }
      await takeIn(page.records, () => {
        where = { ...where!, generation: page.generation, cursor: page.cursor };
        return [kept()];
      });
      if (page.more) continue;
      const now = page.now ?? null;
      if (!now) await takeNow(null);
      else if ('box' in now) await takeNow(now as VaultNow);
      result.gaps ||= partMissing();
      return;
    }
  };

  const lockedBox = async (box: string, contents: object, c: number, atLeast: BoxSize, parts?: number) => {
    const id = await recordId(cipher, keys.ids, box);
    const sealed: Sealed = { n: box, c, d: contents as Record<string, unknown>, ...(parts ? { p: parts } : null) };
    const bytes = await lockRecord(cipher, keys.records, placeOf(id), sealed, atLeast);
    // One that nobody can open again must never leave the device
    const back = await openRecord(cipher, keys, placeOf(id), bytes);
    if (plainText(back) !== plainText(sealed) || !sameBytes(id, placeOf(id).id)) throw new Error('A record came out of its box changed');
    return { id: idForServer(id), box: toBase64(bytes) };
  };

  /** What isn't in a record of its own as it is here. Marks of the rest are taken away. */
  const changed = async (): Promise<string[]> => {
    const all = unsettled(ledger).sort();
    const there = (name: string) => {
      const record = ledger.record(name);
      return !record || boxesOf(name, record).every(([box, contents]) => {
        const k = known(box);
        return k.base > 0 && k.hash === hashOf(contents);
      });
    };
    const done = new Set(all.filter(there));
    if (done.size) await ledger.save([...done].map((name) => ({ name: UNSETTLED + name, json: null })));
    return all.filter((name) => !done.has(name));
  };

  // ── Once a day ─────────────────────────────────────────────────────────────

  /** Which records are written besides what changed: always the same ones, whether they did or not. */
  const daily = (day: Day): Set<string> => {
    const { since, first } = where!;
    const from = [since && since < addDays(day, -DAYS_AGAIN) ? since : addDays(day, -DAYS_AGAIN), addDays(day, -MOST_MISSED)].sort().at(-1)!;
    const names = new Set(ALWAYS_AGAIN);
    // Before there is a first day there is nothing to be like
    for (let d = !first ? day : first > from ? first : from; d < day; d = addDays(d, 1)) names.add(`day/${d}`);
    if (since && sweepBefore(vaultId, day) > since) {
      // The last ones of the time before were written again on the days after it
      const again = addDays(sweepBefore(vaultId, since), -DAYS_AGAIN);
      for (const box of ledger.aside.keys()) {
        const name = box.startsWith(`${KNOWN}day/`) ? recordOf(box.slice(KNOWN.length)) : '';
        if (name && name.slice(4) >= again && name.slice(4) < day) names.add(name);
      }
    }
    return names;
  };

  /** Everything that isn't in its own record yet goes there. False when something came in between. */
  const tidy = async (day: Day, all: boolean): Promise<boolean> => {
    const always = daily(day);
    const waitingFor = await ledger.turn(async () => {
      const boxes: { box: string; contents: object; base: number; c: number; size: BoxSize; parts?: number }[] = [];
      for (const name of new Set([...[...always].sort(), ...(await changed())])) {
        // Today isn't over: its changes wait for tomorrow, unless there are too many of them
        if (!all && name === `day/${day}`) continue;
        const parts = boxesOf(name, ledger.record(name) ?? {});
        for (const [box, contents] of parts) {
          const k = known(box);
          if (!always.has(name) && k.base > 0 && k.hash === hashOf(contents)) continue;
          boxes.push({ box, contents, base: k.base, c: k.c + 1, size: boxSizeOf(ledger, name), ...(name.startsWith('day/') && box.endsWith('/1') ? { parts: parts.length } : null) });
        }
      }
      return boxes;
    });

    let clean = true;
    for (let at = 0; at < waitingFor.length; ) {
      const boxes = new Map<string, { box: string; hash: string; c: number; p?: number }>();
      const changes: RowChange[] = [];
      let size = 0;
      for (; at < waitingFor.length && changes.length < MOST_CHANGES && size < MOST_BYTES; at++) {
        const w = waitingFor[at]!;
        const made = await lockedBox(w.box, w.contents, w.c, w.size, w.parts);
        if (leave.has(made.id)) continue;
        boxes.set(made.id, { box: w.box, hash: hashOf(w.contents), c: w.c, p: w.parts });
        changes.push({ id: made.id, base: w.base, keyNumber, box: made.box });
        size += made.box.length;
      }
      if (!changes.length) continue;
      const answer = await server.save(changes);
      // Restored in between: nothing it says about revisions counts until everything is read again
      if (answer.generation !== where!.generation) return false;
      const conflicts: VaultRecord[] = [];
      await ledger.turn(async () => {
        const saved: Change[] = [];
        for (const r of answer.results) {
          const b = boxes.get(r.id);
          if (!b) continue;
          if (r.status === 'saved') {
            saved.push(remember(b.box, { base: r.revision ?? answer.revision!, c: b.c, hash: b.hash, key: keyNumber, ...(b.p ? { p: b.p } : null) }));
            if (ledger.aside.has(DAMAGED + r.id)) saved.push({ name: DAMAGED + r.id, json: null });
            result.sent += 1;
          } else if (r.status === 'full') result.full = true;
          else {
            clean = false;
            if (r.current) conflicts.push(r.current);
          }
        }
        await ledger.save(saved);
      });
      if (conflicts.length) await takeIn(conflicts, undefined, new Map([...boxes].map(([id, b]) => [id, b.box])));
      if (!clean) return false;
      // Tried again the next time, until there is room
      if (result.full) return true;
    }
    await ledger.turn(async () => {
      where = { ...where!, since: day };
      await ledger.save([kept()]);
    });
    return true;
  };

  // ── Every time ─────────────────────────────────────────────────────────────

  const nowOf = async (day: Day): Promise<Now> => ({
    since: where!.since ?? day,
    first: where!.first ?? day,
    rows: rowsNow(),
    records: Object.fromEntries((await changed()).map((name) => [name, ledger.record(name)!])),
  });
  const fits = (now: Now) => bytesOf(now) <= ROOM;

  await pull();
  for (let round = 0; round < MOST_ROUNDS; round++) {
    // A day that begins while this runs is for the next round
    const day = today();
    const due = !!where!.since && day > where!.since;
    const waits = await ledger.turn(() => nowOf(day));
    // While the key changes, everything has to be in a record locked with the new one
    const all = !fits(waits) || (!!keys.previous && Object.keys(waits.records).length > 0);
    if ((due || all) && !result.full && !(await tidy(day, all))) {
      await pull();
      continue;
    }
    const sending = await ledger.turn(async () => {
      const now = await nowOf(day);
      const hash = hashOf(now);
      // Too much for one box and no room for the records: it stays here until there is
      if ((hash === where!.now.hash && where!.now.key === keyNumber) || !fits(now)) return null;
      const c = where!.now.c + 1;
      const { box } = await lockedBox(NOW, now, c, ROOMY);
      return { base: where!.now.tag, box, now, hash, c };
    });
    if (!sending) {
      for (const [name, key] of ledger.aside) if (name.startsWith(DAMAGED) && Number(key) < keyNumber) result.damaged += 1;
      return result;
    }
    const saved = await server.saveNow({ base: sending.base, keyNumber, box: sending.box });
    if (saved.generation !== where!.generation || saved.status === 'conflict') {
      await pull();
      continue;
    }
    await ledger.turn(async () => {
      const { now, hash, c } = sending;
      const names = Object.fromEntries(Object.entries(now.records).map(([name, contents]) => [name, hashOf(contents)]));
      where = { ...where!, since: now.since, first: now.first, now: { tag: saved.tag, c, hash, key: keyNumber, names } };
      await ledger.save([kept()]);
    });
    result.sent += 1;
    round = -1;
  }
  throw new Error('The records kept changing on the server');
}
