import { sha256 } from '@noble/hashes/sha2';
import { addDays } from '@/features/rhythm/dates';
import type { Day } from '@/features/shared/dates';
import { fromBase64, fromBase64Url, toBase64, utf8 } from '@/vault/bytes';
import { BOX_SIZES, CannotOpen, dayName, idForServer, lockRecord, MOST_IN_A_BOX, openRecord, recordId, sizeFor, type BoxSize, type Cipher, type Sealed } from '@/vault/format';
import { ONLY_PLACE, STRANGE, UNSETTLED, type Change, type Ledger } from './ledger';
import { merged, plainText } from './merge';
import type { DayRecord } from './record';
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
 *   records it belongs to. Every day since the last line (`LINE_DAYS`) is
 *   written with it, changed or not, all with one revision, and in boxes as
 *   large as their neighbours'.
 *
 * Where someone is in the Quran changes with every verse. A save for it alone,
 * whenever it came, would say that they were reading, because nothing else is
 * saved like that. So it starts none, and goes along with the next thing that
 * does: something logged, or the first run of a new day (`resting`).
 *
 * What comes from the server is always joined with what is here, never put in
 * its place. So an old or a wrong answer can't take anything away.
 */

/** The keys of one account's vault, as this device holds them. */
export interface VaultKeys<Key = unknown> {
  cipher: Cipher<Key>;
  vaultId: string;
  keyNumber: number;
  records: Key;
  ids: Key;
  /** Those of lower numbers. Only a device that never read everything with these uses them, and only a restored server has records for them. */
  before?: Record<number, { records: Key; ids: Key }>;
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
/** The requests the syncing makes. `read` throws `CursorAhead` when the server doesn't know the cursor. */
export interface VaultServer {
  read(after: string, nowTag: string | null): Promise<VaultPage>;
  /** `line`: everything since the line before is written for the last time, in one request or more. Each says which line it is. */
  save(changes: RowChange[], line?: number): Promise<VaultSaved>;
  saveNow(now: { base: string | null; keyNumber: number; box: string }): Promise<NowSaved>;
  /** What the server kept of Now when it was replaced, newest first. Of a restored server's under an older key too. */
  olderNows(): Promise<{ keyNumber: number; box: string }[]>;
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
  /** Records a newer app made, that this one can't read. Now or before. */
  newer: number;
  /** Boxes that opened, and that didn't, this time. */
  opened: number;
  broken: number;
  /** Boxes that nobody could open, now or before. A new key can't take them along. */
  damaged: number;
  /** Boxes older than what this device has seen, or another of the same age. Nothing is lost by them, but no honest server has them, except after a restore. */
  older: number;
  /** Records locked with a key that was replaced. They were not taken in. */
  retired: number;
  /** The same, taken in: the server was restored from before this key, and this device had never read everything. */
  restored: number;
  /** Records that another device saw on the server and that never came here: something is held back. */
  missing: number;
}

/** What is remembered of one box on the server: the version this device last had in common with it. */
interface Known {
  /** Its revision, 0 when it isn't there. */
  base: number;
  /** The counter inside it, and the highest that this device ever saw in it: a restored server has older ones. */
  c: number;
  top?: number;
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
  now: { tag: string | null; c: number; hash: string; key: number; names: Record<string, string>; /** Of all in it but the records. */ head?: string };
  /** The most that any device has said there is. */
  claim?: Rows | null;
  /** There were records and no such box, which would have said what they are. */
  lost?: true;
  /** This device has once read everything there was under this key. So it takes in nothing under an older one. */
  whole?: true;
  /** A restored server has records under the key before, and what is there under this one isn't everything. */
  /** `said`: so many of them another device could not read. `tried`: the key numbers this device had when it last read them, and some were under yet another. */
  older?: { claim: number; now: boolean; read: boolean; said?: number; tried?: string };
  /** The day the records were last put in order, and the first day there ever was. */
  since: Day | null;
  first: Day | null;
}
/** How many boxes there are, and the sum of the counters in them. For one key, both only ever grow. */
interface Rows {
  count: number;
  sum: number;
}
/** What is in the box with today's changes. */
interface Now {
  since: Day;
  first: Day;
  /** Of the boxes besides this one, so that a device notices when some are held back. `older`: so many of a restored server's boxes under the key before were never read. */
  rows: Rows & { older?: number };
  records: Record<string, object>;
}

/**
 * Every so many days there is a line. The days before it are written with all
 * the others until a while after it, and then no more. All the days since the
 * last line always have the same revision, and at a line the server moves it
 * on to a round number. So a copy of the server doesn't show on which days the
 * app was opened: someone may well open it less on days they don't pray.
 */
export const LINE_DAYS = 28;
/** People still change the last days, so a line counts only this long after it. */
const LATE = 8;

const KNOWN = '~known/';
/** A box on the server that didn't open, by its id. */
const DAMAGED = '~damaged/';
/** One that a newer app made, by its id. */
const NEWER = '~newer/';
/** One that a restored server still has under a key before, by its id: "1" once it was joined with what is here. */
const OLDER = '~older/';
const WHERE = '~where';
const NOW = 'now/me';
/** Written again each day, changed or not: besides the days, the record that says when someone was excused. */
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
/** The last line up to a day. Not the same day for everybody, and it never moves. */
export function lineBefore(vaultId: string, day: Day): Day {
  const n = numberOf(day);
  const [a, b] = sha256(utf8(vaultId.toLowerCase()));
  return addDays(day, -((((n - (a! * 256 + b!)) % LINE_DAYS) + LINE_DAYS) % LINE_DAYS));
}
/** From which day on everything is written each day. */
export const writtenFrom = (vaultId: string, day: Day): Day => lineBefore(vaultId, addDays(day, -LATE));
/** Only written down where it says more than the counter does. */
const topOf = (c: number, was: Known) => (Math.max(was.c, was.top ?? 0) > c ? { top: Math.max(was.c, was.top ?? 0) } : null);
const nextC = (k: Known | undefined): number => Math.max(k?.c ?? 0, k?.top ?? 0) + 1;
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
    else if (key === 'ticks' || key === 'sizes' || key === 'gone') for (const [id, v] of Object.entries(value)) pieces.push({ at: 0, mark: `${key}/${id}`, cost: bytesOf({ [id]: v }) + around, put: (box) => void (box[key] = { ...box[key], [id]: v }) });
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

async function lockedBox({ cipher, vaultId, keyNumber, records, ids }: VaultKeys, box: string, contents: object, c: number, atLeast: BoxSize, parts?: number) {
  const id = await recordId(cipher, ids, box);
  const place = { vaultId, id, keyNumber };
  const sealed: Sealed = { n: box, c, d: contents as Record<string, unknown>, ...(parts ? { p: parts } : null) };
  const bytes = await lockRecord(cipher, records, place, sealed, atLeast);
  // One that nobody can open again must never leave the device
  if (plainText(await openRecord(cipher, { records, ids }, place, bytes)) !== plainText(sealed)) throw new Error('A record came out of its box changed');
  return { id: idForServer(id), box: toBase64(bytes) };
}
const most = (a: Rows, b: Rows | null | undefined): Rows => ({ count: Math.max(a.count, b?.count ?? 0), sum: Math.max(a.sum, b?.sum ?? 0) });

// ── One run ──────────────────────────────────────────────────────────────────

const read = <T>(ledger: Ledger, name: string): T | undefined => {
  const json = ledger.aside.get(name);
  return json === undefined ? undefined : (JSON.parse(json) as T);
};
const unsettled = (ledger: Ledger): string[] => [...ledger.aside.keys()].filter((name) => name.startsWith(UNSETTLED)).map((name) => name.slice(UNSETTLED.length));

const rests = (ledger: Ledger, name: string): boolean => ledger.aside.get(UNSETTLED + name) === ONLY_PLACE;
/** Records with a change that has not reached the server yet, in any form. Not those where only a place in the Quran is new. */
export function waiting(ledger: Ledger): string[] {
  const there = read<Where>(ledger, WHERE)?.now.names ?? {};
  return unsettled(ledger).filter((name) => !rests(ledger, name) && there[name] !== hashOf(ledger.record(name)));
}
const headOf = ({ records: _records, ...head }: Now): string => hashOf(head);
/** A day without the places in it, and without what a place left behind when it moved on to another day. */
function withoutPlaces(ledger: Ledger, record: object): object {
  const { place: _place, gone, ...rest } = record as DayRecord;
  const others = Object.entries(gone ?? {}).filter(([id]) => !ledger.find('place', id));
  return others.length ? { ...rest, gone: Object.fromEntries(others) } : rest;
}

export async function sync(ledger: Ledger, keys: VaultKeys, server: VaultServer, today: () => Day): Promise<SyncResult> {
  const result: SyncResult = { sent: 0, received: 0, full: false, newer: 0, opened: 0, broken: 0, damaged: 0, older: 0, retired: 0, restored: 0, missing: 0 };
  const { cipher, vaultId, keyNumber } = keys;
  /** In a browser another tab may have a newer key by now, and the rows are that key's: this one has to get it first. */
  const turn = <T>(work: () => Promise<T>): Promise<T> =>
    ledger.turn(async () => {
      const there = read<Where>(ledger, WHERE);
      if (there?.vaultId === vaultId && there.key > keyNumber) throw new NewerKey();
      return work();
    });
  const known = (box: string): Known => {
    const k = read<Known>(ledger, KNOWN + box);
    // A box locked with an earlier key is another box
    return k?.key === keyNumber ? k : { base: 0, c: 0, hash: '', key: keyNumber };
  };
  const remember = (box: string, k: Known): Change => ({ name: KNOWN + box, json: JSON.stringify(k) });
  /** `there`: what the server has of it. Where only a place was missing there, and still is, that stays no reason to send. */
  const mark = (name: string, there?: object): Change => {
    const mine = there && rests(ledger, name) && ledger.record(name);
    return { name: UNSETTLED + name, json: mine && hashOf(withoutPlaces(ledger, mine)) === hashOf(withoutPlaces(ledger, there)) ? ONLY_PLACE : '1' };
  };
  const nowhere = (): Where['now'] => ({ tag: null, c: 0, hash: '', key: keyNumber, names: {} });
  let where = await turn(async () => read<Where>(ledger, WHERE));
  const kept = (): Change => ({ name: WHERE, json: JSON.stringify(where) });
  /** Made by a newer app: not this one's to write over. */
  const leave = new Set<string>();

  /** Null when there's nothing in it for this app. */
  const opened = async (id: Uint8Array | null, number: number, box: string, older = false): Promise<Sealed | null> => {
    if (number > keyNumber) throw new NewerKey();
    const before = older ? keys.before?.[number] : undefined;
    if (number < keyNumber && !before) {
      // The key was replaced because someone else may have it, so they can have made this
      result.retired += 1;
      return null;
    }
    const pair = before ?? keys;
    try {
      const sealed = await openRecord(cipher, pair, { vaultId, id: id ?? (await recordId(cipher, pair.ids, NOW)), keyNumber: number }, fromBase64(box));
      if (id && sealed.n === NOW) {
        // The box with today's changes, given out as a record: no honest server does
        result.broken += 1;
        return null;
      }
      result.opened += 1;
      return sealed;
    } catch (error) {
      if (!(error instanceof CannotOpen)) throw error;
      if (error.why === 'newer' && id) leave.add(idForServer(id));
      else result.broken += 1;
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
    const before = new Map(ledger.days.ids().map((day) => [`day/${day}`, ledger.record(`day/${day}`)!]));
    if (changes.length) settle(ledger, days);
    // What settling changed is a change of this device's, and `save` keeps that version and marks it
    const again = new Set(ledger.changedNames().flatMap((name) => [name, UNSETTLED + name]));
    /** Settling only said where someone is, and nothing else waits there: still no reason to send. */
    const onlyMoved = (name: string): boolean => {
      const was = before.get(name) ?? {};
      if (!name.startsWith('day/') || hashOf(withoutPlaces(ledger, was)) !== hashOf(withoutPlaces(ledger, ledger.record(name)!))) return false;
      const said = changes.findLast((c) => c.name === UNSETTLED + name)?.json ?? ledger.aside.get(UNSETTLED + name);
      return said !== '1' || where!.now.names[name] === hashOf(was);
    };
    await ledger.save(changes.filter((c) => !again.has(c.name)), onlyMoved);
  };

  /** Records from the server. `asked` says which box an id is, for those this device tried to save. */
  const takeIn = (records: VaultRecord[], beside: () => Change[] = () => [], asked?: Map<string, string>) =>
    turn(async () => {
      const changes: Change[] = [];
      const days = new Set<Day>();
      for (const r of records) {
        if (r.keyNumber < keyNumber) {
          // Whoever has the key before may have made this. `takeOlder` says when it's looked at all the same
          result.retired += 1;
          if (!where!.whole && !ledger.aside.has(OLDER + r.id)) changes.push({ name: OLDER + r.id, json: '0' });
          continue;
        }
        const damaged = result.broken;
        const sealed = await opened(fromBase64Url(r.id), r.keyNumber, r.box);
        if (result.broken > damaged) changes.push({ name: DAMAGED + r.id, json: String(r.keyNumber) });
        else if (ledger.aside.has(DAMAGED + r.id)) changes.push({ name: DAMAGED + r.id, json: null });
        if (leave.has(r.id) !== ledger.aside.has(NEWER + r.id)) changes.push({ name: NEWER + r.id, json: leave.has(r.id) ? '1' : null });
        if (!sealed) {
          // One that nobody can open is written over with what is here; the server keeps the old one for a while
          const box = asked?.get(r.id);
          if (box && !leave.has(r.id)) changes.push(remember(box, { ...known(box), base: r.revision, hash: '' }));
          continue;
        }
        const { n: box, c, d: contents } = sealed;
        const hash = hashOf(contents);
        const was = known(box);
        if (c < was.c || (c === was.c && was.hash && hash !== was.hash)) result.older += 1;
        changes.push(remember(box, { base: Math.max(r.revision, was.base), c, ...topOf(c, was), hash, key: keyNumber, ...(sealed.p ? { p: sealed.p } : null) }));
        const name = recordOf(box);
        changes.push(...join(name, contents, days));
        const mine = ledger.record(name);
        // Whether something is still missing there is seen when it is locked
        if (mine && hashOf(mine) !== hash) changes.push(mark(name, contents));
      }
      await finish([...changes, ...beside()], days);
    });

  /** The box with today's changes, as another device left it. */
  const takeNow = (now: VaultNow | null) =>
    turn(async () => {
      if (!now) {
        // Records, and nothing that says what they are: something is held back
        where = { ...where!, now: nowhere(), ...(rowsHere().count ? { lost: true } : null) };
        return ledger.save([kept()]);
      }
      const sealed = await opened(null, now.keyNumber, now.box);
      const days = new Set<Day>();
      const changes: Change[] = [];
      let names: Record<string, string> = {};
      let head: string | undefined;
      if (sealed && sealed.n === NOW) {
        head = headOf(sealed.d as unknown as Now);
        const { since, first, rows, records } = sealed.d as unknown as Now;
        if (sealed.c < where!.now.c) result.older += 1;
        for (const [name, contents] of Object.entries(records)) {
          changes.push(...join(name, contents, days), mark(name, contents));
          names[name] = hashOf(contents);
        }
        const { lost: _found, older: was, ...rest } = where!;
        // Written by a device that has everything: then what is under the key before isn't needed any more
        const before = rows.older && !rest.whole ? { ...rest, older: { ...(was ?? { claim: 0, now: false, read: false }), said: rows.older } } : rest;
        if (!rows.older) for (const name of ledger.aside.keys()) if (name.startsWith(OLDER)) changes.push({ name, json: null });
        where = {
          ...before,
          claim: most({ count: rows.count, sum: rows.sum }, before.claim),
          // A device whose clock is far ahead doesn't decide when the next day begins
          since: [where!.since ?? since, since].filter((d) => d <= addDays(today(), 1)).sort().at(-1) ?? today(),
          first: !where!.first || first < where!.first ? first : where!.first,
        };
      } else names = {};
      where = { ...where!, now: { tag: now.tag, c: Math.max(now.keyNumber === keyNumber ? (sealed?.c ?? 0) : 0, where!.now.c), hash: sealed ? hashOf(sealed.d) : '', key: now.keyNumber, names, head } };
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

  const rowsHere = (): Rows => {
    const rows = { count: 0, sum: 0 };
    for (const [name, json] of ledger.aside) {
      if (!name.startsWith(KNOWN)) continue;
      const k = JSON.parse(json) as Known;
      if (k.key === keyNumber && k.base) {
        rows.count += 1;
        rows.sum += k.c;
      }
    }
    return rows;
  };
  /** A restored server's boxes under the key before that nobody here could read. */
  const missingOlder = (): number => {
    if (!where?.older) return 0;
    const { claim, now, read, said = 0 } = where.older;
    const marks = [...ledger.aside].filter(([name]) => name.startsWith(OLDER));
    const here = Math.max(claim, marks.length) - marks.filter(([, json]) => json === '1').length + (now && !read ? 1 : 0);
    // The box that said what there was may be gone, written over by a device that couldn't read it
    return read ? here : Math.max(here, said);
  };
  const marked = (kind: string) => [...ledger.aside.keys()].filter((name) => name.startsWith(kind)).length;
  const damaged = () => marked(DAMAGED);
  /**
   * How many records never came. A device that lacks some goes on saying what
   * there should be, not what it has: another one would think that's all.
   */
  const missing = (): number => {
    const older = missingOlder();
    if (older) return older;
    const here = rowsHere();
    const unread = damaged() + marked(NEWER);
    const claim = where?.claim ?? { count: 0, sum: 0 };
    const count = claim.count - here.count - unread;
    if (count > 0) return count;
    // An older version of one, or a part of a long day. Of a box that doesn't open nobody knows the counter
    return where?.lost || (!unread && (here.sum < claim.sum || partMissing())) ? 1 : 0;
  };

  /**
   * Starts from nothing: another vault or key, or a server that was restored
   * from an older copy. Everything this device has is looked at again after
   * reading, and what is missing there is sent back.
   */
  const startOver = (generation: string) =>
    turn(async () => {
      const same = where?.vaultId === vaultId && where.key === keyNumber;
      where = { cursor: '0', generation, vaultId, key: keyNumber, now: { ...nowhere(), c: same ? where!.now.c : 0 }, claim: null, since: where?.since ?? null, first: where?.first ?? null, ...(same && where!.whole ? { whole: true } : null) };
      const boxes: Change[] = [];
      for (const [name, json] of ledger.aside) {
        if (name.startsWith(DAMAGED) || name.startsWith(NEWER) || name.startsWith(OLDER)) boxes.push({ name, json: null });
        if (!name.startsWith(KNOWN)) continue;
        const k = JSON.parse(json) as Known;
        // Not there any more, for all this device knows. But its counter goes on from where it was
        boxes.push(k.key === keyNumber && same ? remember(name.slice(KNOWN.length), { base: 0, c: 0, ...topOf(0, k), hash: '', key: keyNumber }) : { name, json: null });
      }
      await ledger.save([...boxes, ...ledger.names().map((name) => mark(name)), kept()]);
    });

  const pull = async (): Promise<void> => {
    // The rows are another vault's or key's. They stay as they are until the server has said that this one is the present
    let anew = where?.vaultId !== vaultId || where.key !== keyNumber;
    for (;;) {
      let page: VaultPage;
      try {
        page = await (anew ? server.read('0', null) : server.read(where!.cursor, where!.now.tag));
      } catch (error) {
        if (!(error instanceof CursorAhead) || anew || where!.cursor === '0') throw error;
        await startOver('');
        continue;
      }
      if (page.vaultId !== vaultId) throw new OtherVault();
      if (page.keyNumber < keyNumber) throw new OlderKey();
      if (page.keyNumber > keyNumber) throw new NewerKey();
      if (anew) {
        await startOver('');
        anew = false;
      }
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
      await takeOlder();
      return;
    }
  };

  /** Every Now under an older key: the one that is there, or, where a device that couldn't read it has written over it, what the server kept of it. */
  const olderNows = async (now: VaultPage['now'] | null): Promise<Pick<VaultNow, 'keyNumber' | 'box'>[]> => {
    const present = now && 'box' in now && now.keyNumber < keyNumber ? [now] : [];
    return [...present, ...(await server.olderNows())].filter((n) => n.keyNumber < keyNumber);
  };
  /**
   * The server was brought back from a copy, and has records under the key
   * before this one. A device that has once read everything has more than that
   * already and takes in nothing. One that never did reads them, but only when
   * there's less under the present key than there should be: anybody with the
   * old key and the server could have made them.
   */
  const takeOlder = async (): Promise<void> => {
    if (where!.whole) return;
    const present = !!where!.now.tag && where!.now.key === keyNumber;
    if (!where!.older) {
      const some = [...ledger.aside.keys()].some((name) => name.startsWith(OLDER));
      const now = !!where!.now.tag && !present;
      if (!some && !now) return;
      if (present && !missing()) return turn(() => ledger.save([...ledger.aside.keys()].filter((name) => name.startsWith(OLDER)).map((name) => ({ name, json: null }))));
      await turn(async () => {
        where = { ...where!, older: { claim: 0, now, read: false } };
        await ledger.save([kept()]);
      });
    }
    const have = Object.keys(keys.before ?? {}).join();
    if (where!.older!.read || !have || where!.older!.tried === have) return;
    let without = false;
    let found = 0;
    for (let after = '0'; ; ) {
      const page = await server.read(after, null);
      after = page.cursor;
      const nows = page.more ? [] : await olderNows(page.now ?? null);
      await turn(async () => {
        const changes: Change[] = [];
        const days = new Set<Day>();
        for (const r of page.records) {
          if (r.keyNumber >= keyNumber || ledger.aside.get(OLDER + r.id) === '1') continue;
          without ||= !keys.before![r.keyNumber];
          const sealed = await opened(fromBase64Url(r.id), r.keyNumber, r.box, true);
          if (!sealed) continue;
          const name = recordOf(sealed.n);
          changes.push(...join(name, sealed.d, days), mark(name), { name: OLDER + r.id, json: '1' });
          result.restored += 1;
          found += 1;
        }
        if (!page.more) {
          let claim = 0;
          // Four copies of it at most, and any of them may have what the others don't. Together they are one box that is missing
          let some = false;
          for (const { keyNumber: number, box } of nows) {
            without ||= !keys.before![number];
            const sealed = await opened(null, number, box, true);
            if (sealed?.n !== NOW) continue;
            const { since, first, rows, records } = sealed.d as unknown as Now;
            for (const [name, contents] of Object.entries(records)) changes.push(...join(name, contents, days), mark(name));
            claim = Math.max(claim, rows.count);
            where = { ...where!, since: where!.since ?? since, first: !where!.first || first < where!.first ? first : where!.first };
            some = true;
          }
          if (some) {
            result.restored += 1;
            found += 1;
          }
          const lacks = Math.max(0, (where!.older!.said ?? 0) - found);
          if (lacks) claim = Math.max(claim, lacks + [...ledger.aside].filter(([name, json]) => name.startsWith(OLDER) && json === '1').length + changes.filter((change) => change.name.startsWith(OLDER)).length);
          where = { ...where!, older: without ? { ...where!.older!, tried: have } : { claim, now: false, read: true } };
          changes.push(kept());
        }
        await finish(changes, days);
      });
      if (!page.more) return;
    }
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
  const daily = (day: Day): { names: Set<string>; line?: number } => {
    const { since, first } = where!;
    const names = new Set(ALWAYS_AGAIN);
    const from = writtenFrom(vaultId, day);
    const before = since ? writtenFrom(vaultId, since) : from;
    // The server lets go of older records at a line, so a device that lacks some doesn't name one
    const line = before < from && !missing() ? Math.floor(numberOf(from) / LINE_DAYS) : undefined;
    // Days that were missed get a box too. Before there is a first day there is nothing to be like
    const start = [[before, from, since ?? day].sort()[0]!, addDays(day, -MOST_MISSED), first ?? day].sort().at(-1)!;
    for (let d = start; d < day; d = addDays(d, 1)) names.add(`day/${d}`);
    if (line !== undefined) {
      for (const box of ledger.aside.keys()) {
        const name = box.startsWith(`${KNOWN}day/`) ? recordOf(box.slice(KNOWN.length)) : '';
        if (name && name.slice(4) >= before && name.slice(4) < day) names.add(name);
      }
    }
    return { names, line };
  };

  /** Boxes that were there once and that a restored server lost, those of empty days too: they'd stand out, and seem to be held back. */
  const goneFromThere = (): string[] =>
    [...ledger.aside].flatMap(([name, json]) => {
      if (!name.startsWith(KNOWN)) return [];
      const k = JSON.parse(json) as Known;
      return k.key === keyNumber && !k.base && k.top ? [name.slice(KNOWN.length)] : [];
    });

  /** Everything that isn't in its own record yet goes there. False when something came in between. */
  const tidy = async (day: Day, all: boolean): Promise<boolean> => {
    const { names: always, line } = daily(day);
    for (const box of goneFromThere()) always.add(recordOf(box));
    // Written over a box that nobody could open: its counter goes on from what the others say, or it would seem to be missing
    let owed = damaged() ? Math.max(0, (where!.claim?.sum ?? 0) - rowsHere().sum) : 0;
    const unread = () => {
      const all = owed;
      owed = 0;
      return all;
    };
    const waitingFor = await turn(async () => {
      const boxes: { box: string; contents: object; base: number; c: number; size: BoxSize; parts?: number }[] = [];
      for (const name of new Set([...[...always].sort(), ...(await changed())])) {
        const gone = goneFromThere().filter((box) => recordOf(box) === name);
        // Today isn't over: its changes wait for tomorrow, unless there are too many of them
        if (!all && name === `day/${day}` && !gone.length) continue;
        const parts = boxesOf(name, ledger.record(name) ?? {});
        // The further parts of a day that was longer once
        const more = gone.filter((box) => !parts.some(([part]) => part === box));
        for (const [box, contents] of [...parts, ...more.map((box): [string, object] => [box, {}])]) {
          const k = known(box);
          if (!always.has(name) && k.base > 0 && k.hash === hashOf(contents)) continue;
          boxes.push({ box, contents, base: k.base, c: nextC(k) + (k.base > 0 && !k.c && !k.hash ? unread() : 0), size: boxSizeOf(ledger, name), ...(name.startsWith('day/') && box.endsWith('/1') ? { parts: parts.length } : null) });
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
        const made = await lockedBox(keys, w.box, w.contents, w.c, w.size, w.parts);
        if (leave.has(made.id)) continue;
        boxes.set(made.id, { box: w.box, hash: hashOf(w.contents), c: w.c, p: w.parts });
        changes.push({ id: made.id, base: w.base, keyNumber, box: made.box });
        size += made.box.length;
      }
      if (!changes.length) continue;
      const answer = await server.save(changes, line);
      // Restored in between: nothing it says about revisions counts until everything is read again
      if (answer.generation !== where!.generation) return false;
      const conflicts: VaultRecord[] = [];
      await turn(async () => {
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
    await turn(async () => {
      where = { ...where!, since: day };
      await ledger.save([kept()]);
    });
    return true;
  };

  // ── Every time ─────────────────────────────────────────────────────────────

  const nowOf = async (day: Day): Promise<Now> => ({
    since: where!.since ?? day,
    first: where!.first ?? day,
    rows: { ...most(rowsHere(), where!.claim), ...(missingOlder() ? { older: missingOlder() } : null) },
    records: Object.fromEntries((await changed()).map((name) => [name, ledger.record(name)!])),
  });
  const fits = (now: Now) => bytesOf(now) <= ROOM;
  /** All that this holds and the server doesn't is where someone is in the Quran. */
  const resting = (now: Now): boolean => {
    const { key, head, names } = where!.now;
    return key === keyNumber && head === headOf(now) && [...new Set([...Object.keys(names), ...Object.keys(now.records)])].every((name) => now.records[name] && (hashOf(now.records[name]) === names[name] || rests(ledger, name)));
  };

  await pull();
  for (let round = 0; round < MOST_ROUNDS; round++) {
    // A day that begins while this runs is for the next round
    const day = today();
    const due = (!!where!.since && day > where!.since) || goneFromThere().length > 0;
    const waits = await turn(() => nowOf(day));
    const all = !fits(waits) && !resting(waits);
    if ((due || all) && !result.full && !(await tidy(day, all))) {
      await pull();
      continue;
    }
    const sending = await turn(async () => {
      const now = await nowOf(day);
      const hash = hashOf(now);
      // Too much for one box and no room for the records: it stays here until there is
      if (hash === where!.now.hash && where!.now.key === keyNumber) {
        // What an earlier version of the app didn't write down
        if (!where!.now.head) {
          where = { ...where!, now: { ...where!.now, head: headOf(now) } };
          await ledger.save([kept()]);
        }
        return null;
      }
      if (resting(now) || !fits(now)) return null;
      const c = where!.now.c + 1;
      const { box } = await lockedBox(keys, NOW, now, c, ROOMY);
      return { base: where!.now.tag, box, now, hash, c };
    });
    if (!sending) {
      result.damaged = damaged();
      result.newer = marked(NEWER);
      result.missing = missing();
      if (!result.missing && !where!.whole) {
        await turn(async () => {
          const { older: _done, ...rest } = where!;
          where = { ...rest, whole: true };
          await ledger.save([...[...ledger.aside.keys()].filter((name) => name.startsWith(OLDER)).map((name) => ({ name, json: null })), kept()]);
        });
      }
      return result;
    }
    const saved = await server.saveNow({ base: sending.base, keyNumber, box: sending.box });
    if (saved.generation !== where!.generation || saved.status === 'conflict') {
      await pull();
      continue;
    }
    await turn(async () => {
      const { now, hash, c } = sending;
      const names = Object.fromEntries(Object.entries(now.records).map(([name, contents]) => [name, hashOf(contents)]));
      where = { ...where!, since: now.since, first: now.first, now: { tag: saved.tag, c, hash, key: keyNumber, names, head: headOf(now) } };
      await ledger.save([kept()]);
    });
    result.sent += 1;
    round = -1;
  }
  throw new Error('The records kept changing on the server');
}

// ── A new key ────────────────────────────────────────────────────────────────

/** What a new vault's key needs to take the place of the old one, once every box is there. */
export interface Ready {
  records: number;
  /** Of every box that is ready, so that no other can take its place. */
  check: string;
  now: string;
  /** What this device had seen of the old one. The server refuses when there is more. */
  after: string;
  nowTag: string | null;
}
/** Which box of what is getting ready is there already, by its name: for which change, its contents' hash, its id and the hash of the box itself. */
const NEXT = '~next/';
type Made = [next: string, contents: string, id: string, box: string];
/** FORMAT.md, "The check of a new key": in the order of the ids' bytes. */
export function checkOf(boxes: { id: Uint8Array; hash: Uint8Array }[]): string {
  const sum = sha256.create();
  const byBytes = (a: Uint8Array, b: Uint8Array) => a[a.findIndex((x, n) => x !== b[n])]! - b[a.findIndex((x, n) => x !== b[n])]!;
  for (const { id, hash } of [...boxes].sort((a, b) => byBytes(a.id, b.id))) sum.update(id).update(hash);
  return toBase64(sum.digest());
}

/**
 * Locks everything again with another key and puts it beside the vault, where
 * it waits (ENCRYPTION.md, "A new key, whole or not at all"). Every box that is
 * there now gets one, those of empty days too. It can be stopped anywhere and
 * goes on where it was. Call it right after a `sync` that found nothing missing.
 */
export async function makeReady(ledger: Ledger, keys: VaultKeys, nextId: string, send: (changes: { id: string; box: string }[]) => Promise<unknown>, day: Day): Promise<Ready> {
  const { boxes, first, nowC, after, nowTag } = await ledger.turn(async () => {
    const where = read<Where>(ledger, WHERE);
    const names = new Set([...ALWAYS_AGAIN, ...ledger.names(), `day/${day}`]);
    const boxes = new Map<string, { contents: object; size: BoxSize; c: number; parts?: number }>();
    // This device's own key again, on a server that names an older one: its counters go on
    const again = where?.vaultId === keys.vaultId && where.key === keys.keyNumber;
    const c = (box: string) => (again ? nextC(read<Known>(ledger, KNOWN + box)) : 1);
    const known = [...ledger.aside.keys()].filter((name) => name.startsWith(KNOWN)).map((name) => name.slice(KNOWN.length));
    for (const box of known) names.add(recordOf(box));
    const start = [where?.first ?? day, addDays(day, -MOST_MISSED)].sort().at(-1)!;
    for (let d = start; d < day; d = addDays(d, 1)) names.add(`day/${d}`);
    for (const name of names) {
      const parts = boxesOf(name, ledger.record(name) ?? {});
      for (const [box, contents] of parts) boxes.set(box, { contents, size: boxSizeOf(ledger, name), c: c(box), ...(name.startsWith('day/') && box.endsWith('/1') ? { parts: parts.length } : null) });
    }
    // A day that was longer once
    for (const box of known) if (!boxes.has(box)) boxes.set(box, { contents: {}, size: boxSizeOf(ledger, recordOf(box)), c: c(box) });
    return { boxes: [...boxes].sort(([a], [b]) => (a < b ? -1 : 1)), first: where?.first ?? day, nowC: 1 + (again ? where.now.c : 0), after: where?.cursor ?? '0', nowTag: where?.now.tag ?? null };
  });
  for (let at = 0; at < boxes.length; ) {
    const changes: { id: string; box: string }[] = [];
    const there: Change[] = [];
    let size = 0;
    for (; at < boxes.length && changes.length < MOST_CHANGES && size < MOST_BYTES; at++) {
      const [box, { contents, size: atLeast, c, parts }] = boxes[at]!;
      const hash = hashOf([contents, parts ?? 0, atLeast]);
      const was = read<Made>(ledger, NEXT + box);
      if (was?.[0] === nextId && was[1] === hash) continue;
      const made = await lockedBox(keys, box, contents, c, atLeast, parts);
      changes.push(made);
      size += made.box.length;
      there.push({ name: NEXT + box, json: JSON.stringify([nextId, hash, made.id, toBase64(sha256(fromBase64(made.box)))] satisfies Made) });
    }
    if (!changes.length) continue;
    await send(changes);
    await ledger.turn(() => ledger.save(there));
  }
  const now: Now = { since: day, first, rows: { count: boxes.length, sum: boxes.reduce((sum, [, { c }]) => sum + c, 0) }, records: {} };
  const check = checkOf(boxes.map(([box]) => read<Made>(ledger, NEXT + box)!).map(([, , id, hash]) => ({ id: fromBase64Url(id), hash: fromBase64(hash) })));
  return { records: boxes.length, check, now: (await lockedBox(keys, NOW, now, nowC, ROOMY)).box, after, nowTag };
}
/** What a server has, without taking anything in: for one that names an older key than this device's. */
export async function readPast(server: VaultServer): Promise<Pick<Ready, 'after' | 'nowTag'>> {
  for (let after = '0'; ; ) {
    const page = await server.read(after, null);
    after = page.cursor;
    if (!page.more) return { after, nowTag: page.now?.tag ?? null };
  }
}
/** Whether this device has once read everything there was under its key. */
export const hasRead = (ledger: Ledger, keyNumber: number): boolean => {
  const where = read<Where>(ledger, WHERE);
  return !!where?.whole && where.key === keyNumber;
};
/** The key this device was just given is of a lower number than its rows: the person typed it for a server that went back. The next `sync` begins anew with it. */
export const lowered = (ledger: Ledger, vaultId: string, keyNumber: number): Promise<void> =>
  ledger.turn(async () => {
    const where = read<Where>(ledger, WHERE);
    if (where?.vaultId === vaultId && where.key > keyNumber) await ledger.save([{ name: WHERE, json: JSON.stringify({ ...where, key: 0, whole: undefined }) }]);
  });
/** The next `sync` reads the server from the beginning. */
export const readAgain = (ledger: Ledger): Promise<void> =>
  ledger.turn(async () => {
    const where = read<Where>(ledger, WHERE);
    if (where) await ledger.save([{ name: WHERE, json: JSON.stringify({ ...where, cursor: '0', generation: '?', now: { ...where.now, tag: null } }) }]);
  });
/**
 * This device made the key that has just taken the place of the old one. So it
 * has everything, and the next `sync` reads it all from the server once more.
 */
export const madeIt = (ledger: Ledger, vaultId: string, keyNumber: number): Promise<void> =>
  ledger.turn(async () => {
    const was = read<Where>(ledger, WHERE);
    const where: Where = { cursor: '0', generation: '', vaultId, key: keyNumber, now: { tag: null, c: 0, hash: '', key: keyNumber, names: {} }, claim: null, since: was?.since ?? null, first: was?.first ?? null, whole: true };
    const aside = [...ledger.aside.keys()].filter((name) => [KNOWN, DAMAGED, NEWER, OLDER, NEXT].some((kind) => name.startsWith(kind)));
    // Its boxes are there. If the server is brought back from a copy before they were read, they are missed
    const boxes = aside.filter((name) => name.startsWith(NEXT)).map((name) => ({ name: KNOWN + name.slice(NEXT.length), json: JSON.stringify({ base: 0, c: 0, top: 1, hash: '', key: keyNumber } satisfies Known) }));
    await ledger.save([...aside.map((name) => ({ name, json: null })), ...boxes, ...ledger.names().map((name) => ({ name: UNSETTLED + name, json: '1' })), { name: WHERE, json: JSON.stringify(where) }]);
  });
/** Nothing is getting ready any more: it took its place, or was given up. */
export const forgetReady = (ledger: Ledger): Promise<void> =>
  ledger.turn(() => ledger.save([...ledger.aside.keys()].filter((name) => name.startsWith(NEXT)).map((name) => ({ name, json: null }))));
