import type { Day } from '@/features/shared/dates';
import { addDays } from '@/features/rhythm/dates';
import { LIST_NAMES, LISTS } from './catalogue';
import { AREA_KEYS, without, type AreaKey, type Ledger } from './ledger';
import type { DayRecord, PrayerEntry, SleepEntry } from './record';

/**
 * Two devices can each do something allowed that isn't allowed together: log
 * the same Fajr, or delete a dhikr the other one is counting. After records
 * from another device came in, this puts such things right, by rules that give
 * the same outcome on every device. What it takes away is what a person
 * replaced, never something only one device had.
 */
export function settle(ledger: Ledger, days: Iterable<Day>): void {
  const touched = [...new Set(days)];
  oneDayEach(ledger, touched);
  for (const day of touched) onePlaceEach(ledger, day);
  onePrayerHabit(ledger);
  oneOfEachKind(ledger);
  keepWhatIsUsed(ledger);
}

const take = (ledger: Ledger, day: Day, key: AreaKey, entry: { id: string; changed: number }) => {
  const record = ledger.days.get(day)!;
  const rows = (record[key] as { id: string }[]).filter((e) => e.id !== entry.id);
  const rest = rows.length ? { ...record, [key]: rows } : (without(record, key) as DayRecord);
  // As old as what is taken, so a later change to it anywhere still brings it back
  ledger.days.set(day, { ...rest, gone: { ...record.gone, [entry.id]: Math.max(entry.changed, record.gone?.[entry.id] ?? 0) } });
};
const older = <T extends { id: string; changed: number }>(a: T, b: T): T => (a.changed !== b.changed ? (a.changed < b.changed ? a : b) : a.id < b.id ? a : b);

/** One moved to another day here and changed on its old day there is on both: it stays where it was changed last. */
function oneDayEach(ledger: Ledger, touched: readonly Day[]): void {
  const known = new Set(touched.flatMap((day) => AREA_KEYS.flatMap((key) => (ledger.days.get(day)?.[key] ?? []).map((e) => e.id))));
  if (!known.size) return;
  const seen = new Map<string, { day: Day; key: AreaKey; entry: { id: string; changed: number } }>();
  for (const day of [...ledger.days.ids()].sort()) {
    for (const key of AREA_KEYS) {
      for (const entry of ledger.days.get(day)?.[key] ?? []) {
        if (!known.has(entry.id)) continue;
        const other = seen.get(entry.id);
        const here = { day, key, entry };
        if (!other) {
          seen.set(entry.id, here);
          continue;
        }
        const [stays, goes] = other.entry.changed >= entry.changed ? [other, here] : [here, other];
        take(ledger, goes.day, goes.key, goes.entry);
        seen.set(entry.id, stays);
      }
    }
  }
  ledger.reindex([...new Set([...seen.values()].map((s) => s.day))]);
}

/** A prayer has one place in the day, and a person sleeps once at a time. The later one says how it was. */
function onePlaceEach(ledger: Ledger, day: Day): void {
  const place = (p: PrayerEntry) => (p.name === 'JUMMAH' ? 'ZUHR' : p.name);
  for (;;) {
    const { prayers = [], sleep = [] } = ledger.days.get(day) ?? {};
    const clash = <T extends PrayerEntry | SleepEntry>(rows: readonly T[], both: (a: T, b: T) => boolean) => {
      for (let i = 0; i < rows.length; i++) for (let j = 0; j < i; j++) if (both(rows[i]!, rows[j]!)) return older(rows[i]!, rows[j]!);
      return undefined;
    };
    const prayer = clash(prayers, (a, b) => place(a) === place(b));
    const night = prayer ? undefined : clash(sleep, (a, b) => a.bed < b.up && a.up > b.bed);
    if (prayer) take(ledger, day, 'prayers', prayer);
    else if (night) take(ledger, day, 'sleep', night);
    else break;
  }
  ledger.reindex([day]);
}

/** The five prayers are in a routine once. The one that was there first stays, with the other's goals. */
function onePrayerHabit(ledger: Ledger): void {
  const [first, ...others] = ledger.habits
    .values()
    .filter((h) => h.kind === 'PRAYERS' && h.archived === undefined)
    .sort((a, b) => a.at - b.at || (a.id < b.id ? -1 : 1));
  for (const h of others) {
    const start = h.spans[0]!.startDate;
    // An empty span: it was never due, so no day counts it twice
    ledger.habits.set(h.id, { ...h, archived: h.at, changed: h.changed + 1, spans: [{ ...h.spans[0]!, endDate: addDays(start, -1) }], spansAt: h.spansAt + 1 });
    for (const g of ledger.goals.values()) {
      if (g.habit !== h.id && !g.also?.includes(h.id)) continue;
      const [habit, ...also] = [...new Set([g.habit!, ...(g.also ?? [])].map((id) => (id === h.id ? first!.id : id)))];
      ledger.goals.set(g.id, { ...without(g, 'also'), habit: habit!, ...(also.length ? { also } : null), changed: g.changed + 1 });
    }
  }
}

/** Ramadan, travel and a hard week are there once. Made on two devices, the one made first stays, with what the other says and the days it was on. */
function oneOfEachKind(ledger: Ledger): void {
  for (const kind of ['RAMADAN', 'TRAVEL', 'HARD'] as const) {
    const all = () => ledger.versions.ids().map((id) => ledger.versions.any(id)!).filter((v) => v.kind === kind).sort((a, b) => a.at - b.at || (a.id < b.id ? -1 : 1));
    const [first, ...others] = all().filter((v) => v.dropped === undefined);
    if (!first) continue;
    if (others.length) {
      // What was said last of a habit holds
      const items = new Map(first.items.map((i) => [i.id, i]));
      for (const item of others.flatMap((v) => v.items)) if ((items.get(item.id)?.changed ?? -1) < item.changed) items.set(item.id, item);
      ledger.versions.set(first.id, { ...first, items: [...items.values()].sort((a, b) => a.at - b.at || (a.id < b.id ? -1 : 1)) });
      for (const other of others) ledger.versions.set(other.id, { ...other, dropped: other.changed + 1, changed: other.changed + 1 });
    }
    // Also one turned on somewhere before it was known there that it became the other
    const gone = new Set(all().flatMap((v) => (v.dropped !== undefined && v.removed === undefined ? [v.id] : [])));
    const record = ledger.calendar.get('me');
    if (record?.switches?.some((s) => gone.has(s.version))) ledger.calendar.set('me', { ...record, switches: record.switches.map((s) => (gone.has(s.version) ? { ...s, version: first.id, changed: s.changed + 1 } : s)) });
  }
}

/** Deleted on one device while another was logging with it: it becomes one that was put away, with its name. */
function keepWhatIsUsed(ledger: Ledger): void {
  const back = <T extends { changed: number; dropped?: number }>(thing: T): T => ({ ...(without(thing, 'dropped') as T), archived: thing.dropped, changed: thing.changed + 1 });
  const dropped = {
    lists: LIST_NAMES.flatMap((list) => (ledger.lists.get(LISTS[list].key)?.items ?? []).filter((i) => i.dropped !== undefined).map((item) => ({ list, item }))),
    skills: ledger.skills.ids().map((id) => ledger.skills.any(id)!).filter((s) => s.dropped !== undefined || s.topics.some((t) => t.dropped !== undefined)),
    intentions: ledger.intentions.ids().map((id) => ledger.intentions.any(id)!).filter((i) => i.dropped !== undefined),
    habits: ledger.habits.ids().map((id) => ledger.habits.any(id)!).filter((h) => h.dropped !== undefined),
  };
  if (!Object.values(dropped).some((d) => d.length)) return;

  const used = new Set<string | undefined | null>();
  for (const d of ledger.days.values()) {
    for (const p of d.prayers ?? []) used.add(p.place);
    for (const key of ['otherPrayers', 'dhikr', 'fasting', 'charity'] as const) for (const e of d[key] ?? []) used.add(e.type);
    for (const e of d.study ?? []) used.add(e.subject).add(e.mode);
    for (const e of d.skills ?? []) used.add(e.skill).add(e.topic);
    for (const e of d.movement ?? []) used.add(e.activity);
    for (const e of d.food ?? []) used.add(e.food);
    for (const e of d.fitrah ?? []) e.practices.forEach((p) => used.add(p));
    for (const e of d.tasks ?? []) used.add(e.intention);
    for (const id of Object.keys(d.ticks ?? {})) used.add(id);
  }
  for (const h of ledger.holds.values()) used.add(h.intention);
  for (const g of ledger.goals.values()) [g.habit, ...(g.also ?? [])].forEach((id) => used.add(id));

  for (const { list, item } of dropped.lists) if (used.has(item.id)) ledger.setOwn(list, back(item));
  for (const s of dropped.skills) {
    const topics = s.topics.map((t) => (t.dropped !== undefined && used.has(t.id) ? back(t) : t));
    const revived = s.dropped !== undefined && (used.has(s.id) || topics.some((t) => used.has(t.id)));
    if (revived || topics.some((t, i) => t !== s.topics[i])) ledger.skills.set(s.id, { ...(revived ? back(s) : s), topics });
  }
  for (const i of dropped.intentions) if (used.has(i.id)) ledger.intentions.set(i.id, back(i));
  for (const h of dropped.habits) if (used.has(h.id)) ledger.habits.set(h.id, back(h));
}
