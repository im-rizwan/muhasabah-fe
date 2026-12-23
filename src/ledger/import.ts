import type { Day } from '@/features/shared/dates';
import { BUILT_IN, LIST_NAMES, type ListName } from './catalogue';
import type { AreaKey, EntryOf, Ledger } from './ledger';
import type { HabitRecord, PrayerKey } from './record';

/**
 * Brings an account kept by today's server into this device's records: read
 * through the same requests the app makes, once, and put down with the ids and
 * times it had. Nothing on the server changes. `compare.ts` then holds the two
 * against each other before anything else is done with the copy.
 */
export type Reader = (path: string, query?: Record<string, string>) => Promise<any>;

type Row = Record<string, any>;
const ms = (iso: string) => Date.parse(iso);
const dayOf = (iso: string): Day => iso.slice(0, 10);
const present = <T extends object>(row: T): T => Object.fromEntries(Object.entries(row).filter(([, v]) => v !== null && v !== undefined)) as T;
const dated = (r: Row) => ({ id: r.id as string, at: ms(r.createdAt), changed: ms(r.updatedAt) });
const archivable = (r: Row) => ({ ...dated(r), ...(r.archivedAt ? { archived: ms(r.archivedAt) } : null) });

/** A built-in item by its name, and one of the person's own by its id. */
function keyOf(list: ListName, item: Row | null | undefined): string | undefined {
  if (!item) return undefined;
  if (!item.isDefault) return item.id;
  const found = BUILT_IN[list].find((b) => b.name.toLowerCase() === String(item.name).toLowerCase());
  if (!found) throw new Error(`An item this app doesn't know, in ${list}`);
  return found.id;
}

/** Each area's list, and an entry of it from a row. */
const ENTRIES: { at: string; key: AreaKey; entry: (r: Row) => Row }[] = [
  { at: 'prayers/daily', key: 'prayers', entry: (r) => ({ name: r.prayerName, status: r.prayerStatus.name, place: keyOf('prayer-locations', r.prayerLocation), felt: r.khushuRating }) },
  { at: 'prayers/other', key: 'otherPrayers', entry: (r) => ({ type: keyOf('other-prayer-types', r.otherPrayerType), rakahs: r.rakahs }) },
  { at: 'quran', key: 'quran', entry: (r) => ({ surah: r.surahNumber, how: r.quranActivityType.name, verses: r.versesCount, juz: r.juzzNumber }) },
  { at: 'dhikr', key: 'dhikr', entry: (r) => ({ type: keyOf('dhikr-types', r.dhikrType), count: r.count }) },
  { at: 'fasting', key: 'fasting', entry: (r) => ({ type: keyOf('fasting-types', r.fastingType) }) },
  { at: 'charity', key: 'charity', entry: (r) => ({ type: keyOf('charity-types', r.charityType) }) },
  { at: 'islamic-study', key: 'study', entry: (r) => ({ subject: keyOf('islamic-study-subjects', r.subject), mode: keyOf('study-modes', r.studyMode), minutes: r.durationMins }) },
  { at: 'skills', key: 'skills', entry: (r) => ({ skill: r.skillId, topic: r.skillTopicId, progress: r.progress }) },
  { at: 'fitness', key: 'movement', entry: (r) => ({ activity: keyOf('fitness-activities', r.fitnessActivity), effort: r.fitnessIntensity?.name, quantity: r.quantity, unit: r.quantityUnit }) },
  { at: 'nutrition', key: 'food', entry: (r) => ({ food: keyOf('nutrition-foods', r.nutritionFood), quantity: r.quantity }) },
  { at: 'sleep', key: 'sleep', entry: (r) => ({ bed: r.bedtime, up: r.wakeupTime, quality: r.sleepQuality }) },
  { at: 'fitrah-practices', key: 'fitrah', entry: (r) => ({ practices: r.practices.map((p: Row) => keyOf('fitrah-practices', p.practice)) }) },
  { at: 'tasks', key: 'tasks', entry: (r) => ({ title: r.title, intention: r.intentionId, priority: r.taskPriority?.name, status: r.taskStatus?.name }) },
];

const PAGE = '100';
async function everyRow(read: Reader, path: string): Promise<Row[]> {
  const rows: Row[] = [];
  for (let page = 1; ; page++) {
    const { items, totalPages } = await read(path, { page: String(page), limit: PAGE });
    rows.push(...items);
    if (page >= totalPages) return rows;
  }
}

/** Days with something ticked, a year at a time: they are only in the days' own summaries. */
async function tickedDays(read: Reader, from: Day, to: Day): Promise<Day[]> {
  const found: Day[] = [];
  const next = (day: Day, n: number) => new Date(ms(`${day}T00:00:00.000Z`) + n * 86_400_000).toISOString().slice(0, 10);
  for (let start = from; start <= to; start = next(start, 366)) {
    const end = next(start, 365);
    const { days } = await read('/tracking/summary/days', { startDate: start, endDate: end });
    found.push(...days.filter((d: Row) => d.counts.routine).map((d: Row) => d.date));
  }
  return found;
}

const KEYS: readonly PrayerKey[] = ['fajr', 'zuhr', 'asr', 'maghrib', 'isha'];
const five = <T>(of: (key: PrayerKey, capital: string) => T) => Object.fromEntries(KEYS.map((k) => [k, of(k, k[0]!.toUpperCase() + k.slice(1))])) as Record<PrayerKey, T>;

export async function importAccount(ledger: Ledger, read: Reader): Promise<void> {
  const all = { includeArchived: 'true' };

  for (const list of LIST_NAMES) {
    const own = ((await read(`/customization/${list}`, all)) as Row[]).filter((i) => !i.isDefault);
    for (const i of own.sort((a, b) => ms(a.createdAt) - ms(b.createdAt))) ledger.setOwn(list, { ...archivable(i), name: i.name, ...(i.requiresRakahCount ? { rakahs: true } : null) });
  }
  for (const s of (await read('/customization/skills', all)) as Row[]) {
    const topics = ((await read(`/customization/skills/${s.id}/topics`, all)) as Row[]).map((t) => ({ ...archivable(t), name: t.name, pending: t.isPending }));
    ledger.skills.set(s.id, { ...archivable(s), name: s.name, topics });
  }
  for (const i of (await read('/customization/intentions', all)) as Row[]) ledger.intentions.set(i.id, { ...archivable(i), name: i.name });

  for (const { at, key, entry } of ENTRIES) {
    // The list is newest first; put down oldest first, as they were made
    for (const r of (await everyRow(read, `/tracking/${at}`)).reverse()) ledger.write(key, dayOf(r.date), present({ ...dated(r), ...entry(r), notes: r.notes }) as unknown as EntryOf<typeof key>);
  }
  for (const r of await everyRow(read, '/tracking/intentions')) {
    ledger.holds.set(r.id, present({ ...dated(r), intention: r.intentionId, day: dayOf(r.date), start: r.startDate && dayOf(r.startDate), end: r.endDate && dayOf(r.endDate), notes: r.notes }));
  }

  const lists: Partial<Record<HabitRecord['kind'], ListName>> = { DHIKR: 'dhikr-types', OTHER_PRAYER: 'other-prayer-types', FASTING: 'fasting-types', CHARITY: 'charity-types', STUDY: 'islamic-study-subjects', MOVEMENT: 'fitness-activities' };
  const names = new Map<string, string>();
  for (const list of new Set(Object.values(lists))) for (const i of (await read(`/customization/${list}`, all)) as Row[]) names.set(i.id, keyOf(list, i)!);
  // One that was deleted since keeps the id it had: it names nothing on the server either
  const ref = (id: string | null) => (id === null ? null : (names.get(id) ?? id));
  for (const h of (await read('/routine/items')) as Row[]) {
    const at = ms(h.createdAt);
    ledger.habits.set(h.id, {
      id: h.id, at, changed: at, kind: h.kind, name: h.name, refId: ref(h.refId), part: h.part, order: h.sortOrder, orderAt: at, spansAt: at, ...(h.archivedAt ? { archived: ms(h.archivedAt) } : null),
      spans: h.spans.map((s: Row) => ({ ...s, steps: s.steps.map((step: Row) => ({ ...step, refId: ref(step.refId) })) })),
    });
  }
  for (const g of (await read('/routine/goals')) as Row[]) {
    const at = ms(g.createdAt);
    ledger.goals.set(g.id, { id: g.id, at, changed: at, kind: g.kind, title: g.title, habit: g.itemId, unit: g.unit, target: g.target, start: g.startDate, end: g.endDate, ended: g.endedOn, steps: g.steps });
  }
  const { date: first } = await read('/tracking/summary/first-day');
  if (first) {
    for (const day of await tickedDays(read, first, new Date(Date.now() + 86_400_000).toISOString().slice(0, 10))) {
      const { routine } = await read('/tracking/summary', { date: day });
      // Their own times aren't given; a midday one says which day they are from
      for (const t of routine as Row[]) ledger.tick(t.itemId, day, { amount: t.amount, unit: t.unit, steps: t.steps, changed: ms(`${day}T12:00:00.000Z`) }, 0);
    }
  }

  const user = await read('/users/profile');
  const config = await read('/prayer-times/config').catch((error: { status?: number }) => {
    if (error.status === 404) return null;
    throw error;
  });
  ledger.about.set('me', {
    changed: ms(user.updatedAt), name: user.displayName, age: user.age, born: user.birthDate ? dayOf(user.birthDate) : null, timeAhead: !!user.timeAhead, city: user.city, country: user.country,
    latitude: user.latitude, longitude: user.longitude, timezone: user.timezone, onboarded: user.isOnboarded,
    times: config && {
      id: config.id, at: ms(user.createdAt), changed: ms(user.updatedAt), automatic: config.calculationMode === 'AUTOMATIC', method: config.apiMethod,
      own: config.manualFajr ? five((_k, capital) => config[`manual${capital}`]) : null, adjust: five((k) => config[`${k}Adjustment`]),
    },
  });
  await ledger.save();
}
