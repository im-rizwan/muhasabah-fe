import type { Day } from '@/features/shared/dates';
import { BUILT_IN, LIST_NAMES, LISTS, type ListName } from './catalogue';
import type { DayRecord, GoalRecord, HabitRecord, HoldRecord, IntentionRecord, ListRecord, Named, OwnItem, ProfileRecord, SkillRecord } from './record';

/** Where records are kept between two openings of the app: a table of names and JSON. */
export interface Shelf {
  all(): Promise<{ name: string; json: string }[]>;
  /** All of them or none. A null takes the record away. */
  save(changes: { name: string; json: string | null }[]): Promise<void>;
}

/** One kind of record, by what comes after its kind in the name. Every change is noted, to be saved. */
export class Records<T> {
  private readonly held = new Map<string, T>();
  constructor(
    readonly kind: string,
    private readonly changed: (name: string) => void,
  ) {}
  get = (id: string): T | undefined => this.held.get(id);
  values = (): T[] => [...this.held.values()];
  ids = (): string[] => [...this.held.keys()];
  set(id: string, value: T): void {
    this.held.set(id, value);
    this.changed(`${this.kind}/${id}`);
  }
  delete(id: string): void {
    if (this.held.delete(id)) this.changed(`${this.kind}/${id}`);
  }
  /** As read from the shelf: nothing to save. */
  put(id: string, value: T): void {
    this.held.set(id, value);
  }
}

/** The areas of a day that hold a list of entries, and the entry each holds. */
export type AreaKey = Exclude<keyof DayRecord, 'ticks' | 'gone'>;
export const AREA_KEYS: readonly AreaKey[] = ['prayers', 'otherPrayers', 'quran', 'dhikr', 'fasting', 'charity', 'study', 'skills', 'movement', 'food', 'sleep', 'fitrah', 'tasks'];
export type EntryOf<K extends AreaKey> = NonNullable<DayRecord[K]>[number];

/**
 * Everything one person keeps on this device, in memory. Records are never
 * changed in place: a changed one is a new object, so what was worked out from
 * the old one is known to be old.
 */
export class Ledger {
  private readonly dirty = new Set<string>();
  private readonly note = (name: string) => {
    this.dirty.add(name);
    this.version += 1;
  };
  /** Goes up with every change. */
  version = 0;

  readonly days = new Records<DayRecord>('day', this.note);
  readonly lists = new Records<ListRecord>('list', this.note);
  readonly skills = new Records<SkillRecord>('skill', this.note);
  readonly intentions = new Records<IntentionRecord>('intention', this.note);
  readonly holds = new Records<HoldRecord>('hold', this.note);
  readonly habits = new Records<HabitRecord>('habit', this.note);
  readonly goals = new Records<GoalRecord>('goal', this.note);
  readonly about = new Records<ProfileRecord>('profile', this.note);
  private readonly kinds: Record<string, Records<any>> = { day: this.days, list: this.lists, skill: this.skills, intention: this.intentions, hold: this.holds, habit: this.habits, goal: this.goals, profile: this.about };

  /** Which day each entry is on. */
  private readonly whereabouts = new Map<string, Day>();

  constructor(private readonly shelf: Shelf) {}

  static async open(shelf: Shelf): Promise<Ledger> {
    const ledger = new Ledger(shelf);
    for (const { name, json } of await shelf.all()) {
      const cut = name.indexOf('/');
      const records = ledger.kinds[name.slice(0, cut)];
      // A kind only a newer app knows stays on the shelf, untouched
      if (!records) continue;
      const id = name.slice(cut + 1);
      const value: unknown = JSON.parse(json);
      records.put(id, value);
      if (records === ledger.days) ledger.index(id, value as DayRecord);
    }
    return ledger;
  }

  /** Keeps what changed since the last time. Nothing is answered before this is done. */
  async save(): Promise<void> {
    if (!this.dirty.size) return;
    const names = [...this.dirty];
    this.dirty.clear();
    try {
      await this.shelf.save(
        names.map((name) => {
          const cut = name.indexOf('/');
          const value = this.kinds[name.slice(0, cut)]!.get(name.slice(cut + 1));
          return { name, json: value === undefined ? null : JSON.stringify(value) };
        }),
      );
    } catch (error) {
      for (const name of names) this.dirty.add(name);
      throw error;
    }
  }

  private index(day: Day, record: DayRecord): void {
    for (const key of AREA_KEYS) for (const entry of record[key] ?? []) this.whereabouts.set(entry.id, day);
  }

  // ── Entries ────────────────────────────────────────────────────────────────

  find<K extends AreaKey>(key: K, id: string): { day: Day; entry: EntryOf<K> } | null {
    const day = this.whereabouts.get(id);
    const entry = day === undefined ? undefined : (this.days.get(day)?.[key] as EntryOf<K>[] | undefined)?.find((e) => e.id === id);
    return entry ? { day: day!, entry } : null;
  }

  /** Every entry of an area with its day, newest day first and the newest entry of a day first. */
  entries<K extends AreaKey>(key: K, from?: Day, to?: Day): { day: Day; entry: EntryOf<K> }[] {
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
  write<K extends AreaKey>(key: K, day: Day, entry: EntryOf<K>): void {
    const before = this.whereabouts.get(entry.id);
    if (before !== undefined && before !== day) this.remove(key, entry.id, entry.changed);
    const record = this.days.get(day) ?? {};
    const rows = (record[key] ?? []) as EntryOf<K>[];
    const at = rows.findIndex((e) => e.id === entry.id);
    const next: DayRecord = { ...record, [key]: at < 0 ? [...rows, entry] : rows.map((e, i) => (i === at ? entry : e)) };
    if (next.gone?.[entry.id] !== undefined) next.gone = without(next.gone, entry.id);
    this.days.set(day, next);
    this.whereabouts.set(entry.id, day);
  }

  remove(key: AreaKey, id: string, when: number): void {
    const day = this.whereabouts.get(id);
    const record = day === undefined ? undefined : this.days.get(day);
    if (!record) return;
    const rows = (record[key] as { id: string }[]).filter((e) => e.id !== id);
    this.days.set(day!, { ...(rows.length ? { ...record, [key]: rows } : without(record, key)), gone: { ...record.gone, [id]: when } });
    this.whereabouts.delete(id);
  }

  /** What was ticked for a habit that day; null clears it. */
  tick(habit: string, day: Day, tick: NonNullable<DayRecord['ticks']>[string] | null, when: number): void {
    const record = this.days.get(day) ?? {};
    const mark = `tick/${habit}`;
    if (tick) {
      this.days.set(day, { ...record, ticks: { ...record.ticks, [habit]: tick }, ...(record.gone?.[mark] !== undefined ? { gone: without(record.gone, mark) } : null) });
    } else if (record.ticks?.[habit]) {
      const ticks = without(record.ticks, habit);
      this.days.set(day, { ...(Object.keys(ticks).length ? { ...record, ticks } : without(record, 'ticks')), gone: { ...record.gone, [mark]: when } });
    }
  }

  // ── Lists ──────────────────────────────────────────────────────────────────

  own = (list: ListName): OwnItem[] => this.lists.get(LISTS[list].key)?.items ?? [];
  setOwn(list: ListName, items: OwnItem[]): void {
    this.lists.set(LISTS[list].key, { items });
  }

  /** What an id from any list is called. */
  named(id: string): Named | undefined {
    for (const list of LIST_NAMES) {
      const item: Named | undefined = BUILT_IN[list].find((i) => i.id === id);
      if (item) return item;
      const own = this.own(list).find((i) => i.id === id);
      if (own) return { id, name: own.name, isDefault: false };
    }
    const mine = this.skills.get(id) ?? this.intentions.get(id);
    return mine && { id, name: mine.name, isDefault: false };
  }

  profile = (): ProfileRecord => this.about.get('me') ?? NOBODY;
}

/** Before anything is known. */
export const NOBODY: ProfileRecord = { changed: 0, name: null, age: null, born: null, timeAhead: false, city: null, country: null, latitude: null, longitude: null, timezone: null, onboarded: false, times: null };

export function without<T extends object, K extends keyof T>(from: T, key: K): Omit<T, K> {
  const { [key]: _gone, ...rest } = from;
  return rest;
}

/** Keeps nothing past the page: for tests and the test copy. */
export class MemoryShelf implements Shelf {
  readonly rows = new Map<string, string>();
  all = async () => [...this.rows].map(([name, json]) => ({ name, json }));
  save = async (changes: { name: string; json: string | null }[]) => {
    for (const { name, json } of changes) {
      if (json === null) this.rows.delete(name);
      else this.rows.set(name, json);
    }
  };
}
