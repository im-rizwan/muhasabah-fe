import type { Day } from '@/features/shared/dates';
import { BUILT_IN, LIST_NAMES, LISTS, type ListName } from './catalogue';
import type { CalendarRecord, DayRecord, GoalRecord, HabitRecord, HoldRecord, IntentionRecord, ListRecord, Named, OwnItem, OwnListRecord, PlanSize, ProfileRecord, RemindersRecord, SkillRecord, VersionRecord } from './record';
import { calendarOf, spansOf, type Calendar } from './calendar';
import { asDone } from './gifts';

export interface Change {
  name: string;
  json: string | null;
}
/** Where records are kept between two openings of the app: a table of names and JSON. */
export interface Shelf {
  all(): Promise<{ name: string; json: string }[]>;
  /** All of them or none. A null takes the row away. */
  save(changes: Change[]): Promise<void>;
  /** Where others may use the same rows (a browser's tabs): does something while they wait. */
  alone?<T>(work: () => Promise<T>): Promise<T>;
  /** The same for a whole exchange with the server, which takes many turns. */
  oneTab?<T>(work: () => Promise<T>): Promise<T>;
  /** Whether someone else saved since this one last read or saved. */
  stale?(): Promise<boolean>;
}
/** This save was refused, and nothing of it kept: another tab had saved since this one read. */
export class SavedInBetween extends Error {
  override name = 'SavedInBetween';
  constructor() {
    super('Another tab saved in between');
  }
}
/** Names that start with this aren't a person's records, but what the syncing has to remember of them. */
const ASIDE = '~';
/** A record that isn't on the server yet as it is here, other than among today's changes (sync.ts). */
export const UNSETTLED = '~unsettled/';
/** The same, where only a place in the Quran is new. That is no reason to send: it goes along with something else (sync.ts, `resting`). */
export const ONLY_PLACE = 'place';
/** A record of a kind only a newer app knows: kept, sent and joined like any other, but not used. */
export const STRANGE = '~strange/';

/** What every record that can be deleted has. */
interface Droppable {
  changed?: number;
  dropped?: number;
}
/** Deleted ones are kept on the shelf, but nothing here shows them unless it asks for `all`. */
const here = <T extends object>(thing: T | undefined): T | undefined => (thing && (thing as Droppable).dropped === undefined ? thing : undefined);
export const present = <T extends Droppable>(things: readonly T[]): T[] => things.filter((t) => t.dropped === undefined);

/** One kind of record, by what comes after its kind in the name. Every change is noted, to be saved. */
export class Records<T extends object> {
  private readonly held = new Map<string, T>();
  constructor(
    readonly kind: string,
    private readonly changed: (name: string) => void,
    /** What stays of one that is deleted. */
    private readonly left: (value: T) => Partial<T> = (value) => value,
  ) {}
  get = (id: string): T | undefined => here(this.held.get(id));
  values = (): T[] => [...this.held.values()].filter((v) => here(v));
  /** Deleted ones too. */
  any = (id: string): T | undefined => this.held.get(id);
  ids = (): string[] => [...this.held.keys()];
  set(id: string, value: T): void {
    // Time never runs backwards for one thing, even when this device's clock does
    this.held.set(id, after(value, this.held.get(id)));
    this.changed(`${this.kind}/${id}`);
  }
  drop(id: string, when: number): void {
    const value = this.get(id);
    if (value) this.set(id, { ...this.left(value), changed: when, dropped: when } as unknown as T);
  }
  clear(): void {
    this.held.clear();
  }
  /** As read from the shelf, or as it came from another device: not a change of this one's. */
  put(id: string, value: T): void {
    this.held.set(id, value);
  }
}

/** A changed version of a thing, later than the one before whatever the clock says. */
function after<T extends object>(value: T, before: object | undefined): T {
  const was = (before as Droppable | undefined)?.changed;
  const is = (value as Droppable).changed;
  return was !== undefined && is !== undefined && is <= was && value !== before ? { ...value, changed: was + 1 } : value;
}

/** What a day holds beside what was done on it: places in the Quran, bookmarks and notes. A day with only these is a day nothing was logged on. */
export type KeptKey = 'place' | 'marks' | 'verseNotes';
export const KEPT_KEYS: readonly KeptKey[] = ['place', 'marks', 'verseNotes'];
/** The areas of a day that hold a list of entries, and the entry each holds. */
export type AreaKey = Exclude<keyof DayRecord, 'ticks' | 'sizes' | 'gone' | KeptKey>;
export const AREA_KEYS: readonly AreaKey[] = ['prayers', 'otherPrayers', 'quran', 'dhikr', 'fasting', 'charity', 'study', 'skills', 'movement', 'food', 'sleep', 'fitrah', 'tasks', 'own'];
export type RowKey = AreaKey | KeptKey;
export const ROW_KEYS: readonly RowKey[] = [...AREA_KEYS, ...KEPT_KEYS];
export type EntryOf<K extends RowKey> = NonNullable<DayRecord[K]>[number];

/** Nobody names one of these, so nothing of it needs to stay. */
const bare = <T extends { id: string; at: number }>({ id, at }: T) => ({ id, at }) as Partial<T>;

/**
 * Everything one person keeps on this device, in memory. Records are never
 * changed in place: a changed one is a new object, so what was worked out from
 * the old one is known to be old.
 */
export class Ledger {
  private readonly dirty = new Set<string>();
  /** What the syncing remembers, by name. Written with `save`, in one piece with the records it is about. */
  readonly aside = new Map<string, string>();
  private readonly note = (name: string) => {
    this.dirty.add(name);
    this.version += 1;
  };
  /** Goes up with every change. */
  version = 0;

  readonly days = new Records<DayRecord>('day', this.note);
  readonly lists = new Records<ListRecord>('list', this.note);
  /** The lists the person made (server/own.ts), by the list's id. */
  readonly owns = new Records<OwnListRecord>('own', this.note);
  readonly skills = new Records<SkillRecord>('skill', this.note);
  readonly intentions = new Records<IntentionRecord>('intention', this.note);
  readonly holds = new Records<HoldRecord>('hold', this.note, bare);
  readonly habits = new Records<HabitRecord>('habit', this.note);
  readonly goals = new Records<GoalRecord>('goal', this.note, bare);
  readonly versions = new Records<VersionRecord>('version', this.note);
  readonly calendar = new Records<CalendarRecord>('calendar', this.note);
  readonly about = new Records<ProfileRecord>('profile', this.note);
  readonly reminders = new Records<RemindersRecord>('reminders', this.note);
  private readonly kinds: Record<string, Records<any>> = { day: this.days, list: this.lists, own: this.owns, skill: this.skills, intention: this.intentions, hold: this.holds, habit: this.habits, goal: this.goals, version: this.versions, calendar: this.calendar, profile: this.about, reminders: this.reminders };

  /** Which day each entry is on. */
  private readonly whereabouts = new Map<string, Day>();

  constructor(private readonly shelf: Shelf) {}

  static async open(shelf: Shelf): Promise<Ledger> {
    const ledger = new Ledger(shelf);
    await ledger.read();
    return ledger;
  }

  /** Everything from the shelf, in place of what is held. */
  private async read(): Promise<void> {
    // An empty row held nothing: one app before this could write it (after a refused save), and must not stop this one
    const rows = (await this.shelf.all()).filter(({ json }) => json && json !== 'null');
    this.aside.clear();
    this.whereabouts.clear();
    // A change whose save was refused is gone with what was held; whoever made it was told so, and makes it again
    this.dirty.clear();
    this.torn = true;
    for (const records of Object.values(this.kinds)) records.clear();
    // One that was strange to the app before this version: first, so the record itself wins once there is one
    for (const { name, json } of rows) if (name.startsWith(STRANGE) && this.knows(name.slice(STRANGE.length))) this.receive(name.slice(STRANGE.length), JSON.parse(json) as object);
    for (const { name, json } of rows) {
      if (name.startsWith(ASIDE)) {
        this.aside.set(name, json);
        continue;
      }
      const cut = name.indexOf('/');
      const records = this.kinds[name.slice(0, cut)];
      if (!records) continue;
      const id = name.slice(cut + 1);
      const value: unknown = JSON.parse(json);
      records.put(id, value);
      if (records === this.days) this.index(id, value as DayRecord);
    }
    this.torn = false;
    this.version += 1;
  }

  /** All of it, to go to another shelf. */
  rows = (): Promise<{ name: string; json: string }[]> => this.shelf.all();
  async take(rows: Change[]): Promise<void> {
    await this.turn(async () => {
      await this.shelf.save(rows);
      await this.read();
    });
  }

  private torn = false;
  private before: Promise<unknown> = Promise.resolve();
  /** One piece of work at a time, so nothing sees another's half done. */
  turn<T>(work: () => Promise<T>): Promise<T> {
    const { shelf } = this;
    const fresh = async () => {
      if (this.torn || (await shelf.stale?.())) await this.read();
      return work();
    };
    const turn = this.before.then(() => (shelf.alone ? shelf.alone(fresh) : fresh()));
    this.before = turn.catch(() => undefined);
    return turn;
  }

  /** Keeps what changed since the last time, and what is given beside it. Nothing is answered before this is done. `rests`: whose change is no reason to send. */
  async save(beside: Change[] = [], rests: (name: string) => boolean = () => false): Promise<void> {
    if (!this.dirty.size && !beside.length) return;
    // Never the name of something that isn't there
    const names = [...this.dirty].filter((name) => this.record(name));
    const changes: Change[] = [...names.flatMap((name) => [{ name, json: JSON.stringify(this.record(name)) }, { name: UNSETTLED + name, json: rests(name) ? ONLY_PLACE : '1' }]), ...beside];
    this.dirty.clear();
    try {
      await this.shelf.save(changes);
    } catch (error) {
      // What is held isn't what is kept any more. The next turn starts by reading that, and whoever was refused asks again
      this.torn = true;
      throw error;
    }
    for (const { name, json } of changes) {
      if (!name.startsWith(ASIDE)) continue;
      if (json === null) this.aside.delete(name);
      else this.aside.set(name, json);
    }
  }

  /** A record by its whole name, deleted ones and strange ones too. */
  record(name: string): object | undefined {
    const cut = name.indexOf('/');
    const records = this.kinds[name.slice(0, cut)];
    if (records) return records.any(name.slice(cut + 1));
    const strange = this.aside.get(STRANGE + name);
    return strange === undefined ? undefined : (JSON.parse(strange) as object);
  }
  /** Records changed on this device since the last save. */
  changedNames = (): string[] => [...this.dirty];
  names = (): string[] => [
    ...Object.entries(this.kinds).flatMap(([kind, records]) => records.ids().map((id) => `${kind}/${id}`)),
    ...[...this.aside.keys()].filter((name) => name.startsWith(STRANGE) && !this.knows(name.slice(STRANGE.length))).map((name) => name.slice(STRANGE.length)),
  ];
  knows = (name: string): boolean => name.slice(0, name.indexOf('/')) in this.kinds;
  /** A record as it came from another device, already made one with this device's. The caller keeps it. */
  receive(name: string, value: object): void {
    const cut = name.indexOf('/');
    const id = name.slice(cut + 1);
    const before = this.kinds[name.slice(0, cut)]!.any(id);
    this.kinds[name.slice(0, cut)]!.put(id, value);
    if (name.startsWith('day/')) {
      for (const key of ROW_KEYS) for (const entry of (before as DayRecord | undefined)?.[key] ?? []) if (this.whereabouts.get(entry.id) === id) this.whereabouts.delete(entry.id);
      this.index(id, value as DayRecord);
    }
    this.version += 1;
  }

  private index(day: Day, record: DayRecord): void {
    for (const key of ROW_KEYS) for (const entry of record[key] ?? []) this.whereabouts.set(entry.id, day);
  }

  /** After entries were taken off or put on a day by hand. */
  reindex(days: readonly Day[]): void {
    for (const day of days) this.index(day, this.days.get(day) ?? {});
  }

  // ── Entries ────────────────────────────────────────────────────────────────

  find<K extends RowKey>(key: K, id: string): { day: Day; entry: EntryOf<K> } | null {
    const day = this.whereabouts.get(id);
    const entry = day === undefined ? undefined : (this.days.get(day)?.[key] as EntryOf<K>[] | undefined)?.find((e) => e.id === id);
    return entry ? { day: day!, entry } : null;
  }

  /** Every entry of an area with its day, newest day first and the newest entry of a day first. */
  entries<K extends RowKey>(key: K, from?: Day, to?: Day): { day: Day; entry: EntryOf<K> }[] {
    const found: { day: Day; entry: EntryOf<K> }[] = [];
    for (const day of this.days.ids()) {
      if ((from && day < from) || (to && day > to)) continue;
      // Backwards, so of two made in the same moment the later one is first
      const rows = (this.days.get(day)![key] ?? []) as EntryOf<K>[];
      for (let i = rows.length - 1; i >= 0; i--) found.push({ day, entry: rows[i]! });
    }
    return found.sort((a, b) => (a.day !== b.day ? (a.day < b.day ? 1 : -1) : b.entry.at - a.entry.at));
  }

  /** Puts an entry on a day: a new one at the end, a changed one where it was. */
  write<K extends RowKey>(key: K, day: Day, entry: EntryOf<K>): void {
    const before = this.whereabouts.get(entry.id);
    if (before !== undefined && before !== day) this.remove(key, entry.id, entry.changed);
    const record = this.days.get(day) ?? {};
    const rows = (record[key] ?? []) as EntryOf<K>[];
    const at = rows.findIndex((e) => e.id === entry.id);
    entry = after(entry, at < 0 ? removedAt(record, entry.id) : rows[at]);
    const next: DayRecord = { ...record, [key]: at < 0 ? [...rows, entry] : rows.map((e, i) => (i === at ? entry : e)) };
    if (next.gone?.[entry.id] !== undefined) next.gone = without(next.gone, entry.id);
    this.days.set(day, next);
    this.whereabouts.set(entry.id, day);
  }

  remove(key: RowKey, id: string, asked: number): void {
    const day = this.whereabouts.get(id);
    const record = day === undefined ? undefined : this.days.get(day);
    if (!record) return;
    const rows = (record[key] as { id: string }[]).filter((e) => e.id !== id);
    const when = Math.max(asked, (record[key] as { id: string; changed: number }[]).find((e) => e.id === id)?.changed ?? 0);
    this.days.set(day!, { ...(rows.length ? { ...record, [key]: rows } : without(record, key)), gone: { ...record.gone, [id]: when } });
    this.whereabouts.delete(id);
  }

  /** What was ticked for a habit that day; null clears it. */
  tick(habit: string, day: Day, tick: NonNullable<DayRecord['ticks']>[string] | null, asked: number): void {
    const record = this.days.get(day) ?? {};
    const mark = `tick/${habit}`;
    const was = record.ticks?.[habit];
    const when = Math.max(asked, was?.changed ?? 0);
    if (tick) {
      tick = after(tick, was ?? removedAt(record, mark));
      this.days.set(day, { ...record, ticks: { ...record.ticks, [habit]: tick }, ...(record.gone?.[mark] !== undefined ? { gone: without(record.gone, mark) } : null) });
    } else if (record.ticks?.[habit]) {
      const ticks = without(record.ticks, habit);
      this.days.set(day, { ...(Object.keys(ticks).length ? { ...record, ticks } : without(record, 'ticks')), gone: { ...record.gone, [mark]: when } });
    }
  }

  /** The day keeps what it asked of a habit, whatever is asked from now on. */
  hold(habit: string, day: Day, plan: PlanSize, now: number): void {
    const record = this.days.get(day) ?? {};
    this.days.set(day, { ...record, sizes: { ...record.sizes, [habit]: { plan, ...(record.ticks?.[habit]?.changed === undefined ? null : { tick: record.ticks[habit]!.changed }), changed: Math.max(now, (record.sizes?.[habit]?.changed ?? 0) + 1) } } });
  }

  // ── Lists ──────────────────────────────────────────────────────────────────

  /** The person's own items in a list. */
  own = (list: ListName): OwnItem[] => present(this.lists.get(LISTS[list].key)?.items ?? []);
  setOwn(list: ListName, item: OwnItem): void {
    const { key } = LISTS[list];
    const { items = [], ...rest } = this.lists.get(key) ?? {};
    this.lists.set(key, { ...rest, items: put(items, item) });
  }

  /** What an id from any list is called, also one that was deleted while another device was using it. */
  item(list: ListName, id: string): OwnItem | undefined {
    return this.lists.get(LISTS[list].key)?.items?.find((i) => i.id === id);
  }
  named(id: string): Named | undefined {
    for (const list of LIST_NAMES) {
      const item: Named | undefined = BUILT_IN[list].find((i) => i.id === id);
      if (item) return item;
      const own = this.item(list, id);
      if (own) return { id, name: own.name, isDefault: false };
    }
    const mine = this.skills.any(id) ?? this.intentions.any(id);
    return mine && { id, name: mine.name, isDefault: false };
  }

  private counted: { version: number; of: readonly unknown[]; calendar: Calendar } | null = null;
  /** The versions, when each is on, and the excused days. The same object for as long as none of it changes. */
  when(): Calendar {
    if (this.counted?.version === this.version) return this.counted.calendar;
    const of = [this.calendar.get('me'), ...this.versions.ids().map((id) => this.versions.any(id)!)] as const;
    const same = this.counted?.of.length === of.length && of.every((x, i) => x === this.counted!.of[i]);
    const [record, ...versions] = of;
    this.counted = { version: this.version, of, calendar: same ? this.counted!.calendar : calendarOf(record, versions) };
    this.logged = this.days.ids().filter((d) => this.days.get(d)).sort();
    return this.counted.calendar;
  }
  private logged: Day[] = [];
  private readonly worked = new WeakMap<HabitRecord, { version: number; calendar: Calendar; spans: HabitRecord['spans']; habit: HabitRecord }>();
  /** A habit as it is on each day, the versions and excused days worked in. */
  real = <T extends HabitRecord>(habit: T): T => {
    const calendar = this.when();
    const known = this.worked.get(habit);
    if (known?.version === this.version) return known.habit as T;
    const planned = known?.calendar === calendar ? known.spans : (spansOf(habit, calendar) as T['spans']);
    const spans = asDone(habit, planned, calendar, this.logged, this.days.get);
    const real = spans === habit.spans ? habit : { ...habit, spans: spans as T['spans'] };
    this.worked.set(habit, { version: this.version, calendar, spans: planned, habit: real });
    return real;
  };

  /** What the plan alone asks of it, without what was done. */
  planned = (habit: HabitRecord): HabitRecord => (this.real(habit), { ...habit, spans: this.worked.get(habit)!.spans });

  profile = (): ProfileRecord => this.about.get('me') ?? NOBODY;
}

/** Before anything is known. */
export const NOBODY: ProfileRecord = { changed: 0, name: null, age: null, born: null, timeAhead: false, city: null, country: null, latitude: null, longitude: null, timezone: null, onboarded: false, times: null };

/** A row put in its place: at the end when it's new. */
export const put = <T extends { id: string }>(rows: readonly T[], row: T): T[] => {
  const at = rows.findIndex((r) => r.id === row.id);
  return at < 0 ? [...rows, row] : rows.map((r, i) => (i === at ? after(row, r) : r));
};
/** An entry removed from a day and made again has to be later than its removal. */
const removedAt = (record: DayRecord, mark: string) => (record.gone?.[mark] === undefined ? undefined : { changed: record.gone[mark] });

export function without<T extends object, K extends keyof T>(from: T, key: K): Omit<T, K> {
  const { [key]: _gone, ...rest } = from;
  return rest;
}

/** Keeps nothing past the page: for tests and the test copy. */
export class MemoryShelf implements Shelf {
  readonly rows = new Map<string, string>();
  all = async () => [...this.rows].map(([name, json]) => ({ name, json }));
  save = async (changes: Change[]) => {
    for (const { name, json } of changes) {
      if (json === null) this.rows.delete(name);
      else this.rows.set(name, json);
    }
  };
}
