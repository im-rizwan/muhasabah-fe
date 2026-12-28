import type { InsightArea, RangeInsights } from '@/api/rhythm';
import { insightArea } from '@/api/schemas';
import { eachDay } from '@/features/rhythm/dates';
import { spanOn } from '@/features/routine/credit';
import { sameWord } from './words';
import type { Day } from '@/features/shared/dates';
import { creditIn, creditInWeek, dhikrOf, loggedAsItself, slotOf } from './credit';
import { ownInsights } from './own';
import type { DayRecord, HabitPlan, HoldPlan, Named, OwnListRecord, PrayerEntry, RoutineKind, SkillPlan } from './record';

/**
 * Everything Rhythm shows for a range, worked out on the device. The same
 * answer as today's server gives (track-your-life, modules/tracking/
 * insights.ts), which this takes the place of; `ledger/__tests__` holds the two
 * side by side.
 *
 * What counts:
 * - Only what was logged. A prayer logged as missed is never counted.
 * - Jumu'ah fills Dhuhr's place, and each of the five counts once a day.
 * - A task counts once it is done, on its own date.
 * - A tick in the routine counts like a log of the same thing: its area that
 *   day, and its amount in the totals where the units agree.
 * - What was kept is set beside what was planned, only for what the person
 *   chose. A day still under way is planned only once it is kept.
 */
export interface Book {
  day(day: Day): DayRecord | undefined;
  /** What an id from any list is called; undefined if it isn't known. */
  named(id: string): Named | undefined;
  surahName(surah: number): string;
  /** In the person's order. */
  habits: readonly HabitPlan[];
  /** By when they were added. */
  skills: readonly SkillPlan[];
  /** A skill's newest entry from before a day; null if it has none. */
  progressBefore(skill: string, day: Day): number | null;
  /** By first day, then the day they were made. */
  holds: readonly HoldPlan[];
  /** The lists the person made, in their order. */
  own?: readonly OwnListRecord[];
}

const AREAS = insightArea.options;
const FIVE = ['FAJR', 'ZUHR', 'ASR', 'MAGHRIB', 'ISHA'] as const;

/** Where a habit's days show on the calendar. */
const AREA_OF: Record<RoutineKind, InsightArea> = {
  PRAYERS: 'prayer',
  OTHER_PRAYER: 'prayer',
  QURAN: 'quran',
  DHIKR: 'dhikr',
  FASTING: 'fasting',
  CHARITY: 'charity',
  STUDY: 'study',
  MOVEMENT: 'health',
  SLEEP: 'health',
  FOOD: 'health',
  CARE: 'health',
  SKILL: 'skills',
  CUSTOM: 'tasks',
};

/** The fixed words of the server's reference lists, in its order. */
export const PRAYER_STATUSES = [
  { name: 'PRAYED_ON_TIME', label: 'Prayed on Time' },
  { name: 'PRAYED_LATE', label: 'Prayed Late' },
  { name: 'QADA', label: 'Qada' },
  { name: 'MISSED', label: 'Missed' },
] as const;
export const QURAN_ACTIVITIES = [
  { name: 'RECITATION', label: 'Recitation' },
  { name: 'MEMORIZATION', label: 'Memorization' },
  { name: 'REVISION', label: 'Revision' },
  { name: 'TAFSIR', label: 'Tafsir' },
  { name: 'TRANSLATION', label: 'Translation' },
  { name: 'LISTENING', label: 'Listening' },
] as const;

/**
 * Counts by id, with the days each was there. The same thing can come from a
 * list's own row and from a habit that stands for it: the row names it, and of
 * several habits the first in the person's order does.
 */
class Tally {
  private rows = new Map<string, { row: Named; rank: number; count: number; days: number; last: Day | null }>();
  add(row: Named | undefined, day: Day, amount = 1, rank = -1): void {
    if (!row) return;
    let held = this.rows.get(row.id);
    if (!held) this.rows.set(row.id, (held = { row, rank, count: 0, days: 0, last: null }));
    else if (rank < held.rank) {
      held.row = row;
      held.rank = rank;
    }
    held.count += amount;
    if (held.last !== day) held.days += 1;
    held.last = day;
  }
  /** Largest first, then by name. */
  list(by: 'count' | 'days' = 'count') {
    return [...this.rows.values()]
      .sort((a, b) => b[by] - a[by] || a.row.name.localeCompare(b.row.name))
      .map(({ row, count, days }) => ({ id: row.id, name: row.name, isDefault: row.isDefault, count, days }));
  }
}

const add = <K>(map: Map<K, number>, key: K, n = 1) => map.set(key, (map.get(key) ?? 0) + n);

/** Of the entries in one prayer's place, the one changed last. Older accounts can hold two. */
function fiveOf(prayers: readonly PrayerEntry[] | undefined): PrayerEntry[] {
  const kept = new Map<string, PrayerEntry>();
  for (const p of prayers ?? []) {
    if (p.status === 'MISSED') continue;
    const held = kept.get(slotOf(p.name));
    if (!held || p.changed > held.changed || (p.changed === held.changed && p.id > held.id)) kept.set(slotOf(p.name), p);
  }
  return [...kept.values()];
}

function median(values: number[]): number | null {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = sorted.length >> 1;
  return sorted.length % 2 ? sorted[mid]! : Math.round((sorted[mid - 1]! + sorted[mid]!) / 2);
}

export function rangeInsights(book: Book, start: Day, end: Day, today: Day | null): RangeInsights {
  const dates = eachDay(start, end);
  const rows: RangeInsights['days'] = [];

  const slotDays = new Map<string, number>();
  const statuses = new Map<string, number>();
  const places = new Tally();
  const ratings = new Map<number, number>();
  const otherPrayers = new Tally();
  let prayersLogged = 0;
  let prayerDays = 0;

  const activities = new Map<string, number>();
  const surahs = new Map<number, number>();
  let verses = 0;
  let quranDays = 0;

  const dhikr = new Tally();
  let dhikrCount = 0;
  let dhikrDays = 0;
  const fasts = new Tally();
  let fastCount = 0;
  const gifts = new Tally();
  let giftCount = 0;

  const subjects = new Tally();
  let studyMinutes = 0;
  let studySessions = 0;
  let studyDays = 0;
  const skillEntries = new Map<string, { day: Day; at: number; progress: number }[]>();

  const moved = new Tally();
  let movedMinutes = 0;
  let movedDays = 0;
  let healthDays = 0;
  const foods = new Tally();
  const fitrah = new Tally();
  const nights = new Map<number, number>();
  let nightCount = 0;
  const slept: number[] = [];

  let tasksDone = 0;
  const doneFor = new Map<string, Day[]>();

  // A habit is looked at only from its first span on
  const habits = book.habits.map((habit, rank) => ({
    habit,
    rank,
    name: { id: habit.refId ?? habit.id, name: habit.name, isDefault: false },
    from: habit.spans[0]?.startDate ?? '9',
    // A total is in one unit, the newest: pages from before a change to minutes are left out of it
    unitNow: habit.spans.filter((s) => s.startDate <= end).pop(),
    askedDays: [] as Day[],
    keptDays: [] as Day[],
    partDays: [] as Day[],
    planned: 0,
    kept: 0,
    total: 0,
  }));

  for (const day of dates) {
    const record = book.day(day);
    const areas = new Set<InsightArea>();
    let prayers = 0;
    let dayVerses = 0;
    let dayTasks = 0;
    let quran = false;
    let remembered = false;
    let studied = false;
    let walked = false;
    let fasted = false;

    if (record) {
      for (const p of fiveOf(record.prayers)) {
        prayers += 1;
        add(slotDays, slotOf(p.name));
        add(statuses, p.status);
        if (p.place) places.add(book.named(p.place), day);
        if (p.felt && p.felt >= 1 && p.felt <= 5) add(ratings, p.felt);
      }
      if (prayers) areas.add('prayer');
      for (const o of record.otherPrayers ?? []) {
        areas.add('prayer');
        otherPrayers.add(book.named(o.type), day);
      }
      for (const q of record.quran ?? []) {
        quran = true;
        dayVerses += q.verses;
        add(activities, q.how, q.verses);
        add(surahs, q.surah, q.verses);
      }
      for (const d of record.dhikr ?? []) {
        remembered = true;
        dhikrCount += d.count;
        dhikr.add(book.named(d.type), day, d.count);
      }
      for (const f of record.fasting ?? []) {
        fasted = true;
        fastCount += 1;
        fasts.add(book.named(f.type), day);
      }
      for (const c of record.charity ?? []) {
        areas.add('charity');
        giftCount += 1;
        gifts.add(book.named(c.type), day);
      }
      for (const s of record.study ?? []) {
        studied = true;
        studyMinutes += s.minutes;
        studySessions += 1;
        subjects.add(book.named(s.subject), day, s.minutes);
      }
      for (const s of record.skills ?? []) {
        areas.add('skills');
        const list = skillEntries.get(s.skill);
        if (list) list.push({ day, at: s.at, progress: s.progress });
        else skillEntries.set(s.skill, [{ day, at: s.at, progress: s.progress }]);
      }
      for (const m of record.movement ?? []) {
        areas.add('health');
        // Only time counts as moved; reps and distances are kept in their own list
        if (m.unit !== 'minutes') continue;
        walked = true;
        movedMinutes += m.quantity;
        moved.add(book.named(m.activity), day, m.quantity);
      }
      for (const f of record.food ?? []) {
        areas.add('health');
        foods.add(book.named(f.food), day);
      }
      const qualities: number[] = [];
      for (const s of record.sleep ?? []) {
        areas.add('health');
        const minutes = Math.round((Date.parse(s.up) - Date.parse(s.bed)) / 60_000);
        if (minutes > 0) slept.push(minutes);
        if (s.quality && s.quality >= 1 && s.quality <= 5 && !qualities.includes(s.quality)) qualities.push(s.quality);
      }
      if (record.sleep?.length) nightCount += 1;
      for (const q of qualities) add(nights, q);
      for (const f of record.fitrah ?? []) {
        areas.add('health');
        for (const id of new Set(f.practices)) fitrah.add(book.named(id), day);
      }
      for (const t of record.tasks ?? []) {
        if (t.status !== 'COMPLETED') continue;
        areas.add('tasks');
        dayTasks += 1;
        if (!t.intention) continue;
        const list = doneFor.get(t.intention);
        if (list) list.push(day);
        else doneFor.set(t.intention, [day]);
      }
    }

    // ── The routine, over what was logged ──
    let planned = 0;
    let kept = 0;
    for (const h of habits) {
      const { habit } = h;
      const tick = record?.ticks?.[habit.id];
      if (day < h.from && !tick) continue;
      const span = spanOn(habit, day);
      if (tick && (tick.amount > 0 || tick.steps.length > 0)) {
        const { amount, unit } = tick;
        const area = AREA_OF[habit.kind];
        areas.add(area);
        const twice = loggedAsItself(habit, record!);
        switch (habit.kind) {
          case 'QURAN':
            quran = true;
            if (unit === 'VERSES') dayVerses += amount;
            break;
          case 'DHIKR':
            remembered = true;
            if (unit === 'COUNT' && amount > 0) {
              dhikrCount += amount;
              dhikr.add(h.name, day, amount, h.rank);
            }
            for (const step of span?.steps ?? []) {
              if (!tick.steps.includes(step.id)) continue;
              // A step ticked over what was already logged adds only the rest of it
              const rest = Math.max(0, step.count - dhikrOf(record!, step.refId));
              dhikrCount += rest;
              if (rest) dhikr.add({ id: step.refId ?? step.id, name: step.name, isDefault: false }, day, rest, h.rank);
            }
            break;
          case 'OTHER_PRAYER':
            if (!twice) otherPrayers.add(h.name, day, 1, h.rank);
            break;
          case 'FASTING':
            // One day holds one fast, however many habits it was ticked on
            if (!fasted) {
              fasted = true;
              fastCount += 1;
              fasts.add(h.name, day, 1, h.rank);
            }
            break;
          case 'CHARITY':
            if (!twice) {
              giftCount += 1;
              gifts.add(h.name, day, 1, h.rank);
            }
            break;
          case 'STUDY':
            studied = true;
            if (!twice) studySessions += 1;
            if (unit === 'MINUTES') {
              studyMinutes += amount;
              subjects.add(h.name, day, amount, h.rank);
            }
            break;
          case 'MOVEMENT':
            if (unit === 'MINUTES') {
              walked = true;
              movedMinutes += amount;
              moved.add(h.name, day, amount, h.rank);
            }
            break;
          case 'FOOD':
            if (!twice) foods.add(h.name, day, 1, h.rank);
            break;
          case 'CARE':
            if (!twice) fitrah.add(h.name, day, 1, h.rank);
            break;
          default:
        }
      }
      if (!span) continue;
      const credit = span.perWeek ? creditInWeek(habit, span, day, book.day) : creditIn(habit, span, day, record, tick);
      if (span.unit === h.unitNow?.unit && sameWord(span.word, h.unitNow.word)) h.total += credit.amount;
      if (credit.kept) h.keptDays.push(day);
      else if (credit.amount > 0) h.partDays.push(day);
      if (credit.planned && (credit.kept || today === null || day < today)) {
        planned += 1;
        h.planned += 1;
        if (span.perWeek) h.askedDays.push(day);
        if (credit.kept) {
          kept += 1;
          h.kept += 1;
        }
      }
    }

    if (quran) areas.add('quran');
    if (remembered) areas.add('dhikr');
    if (fasted) areas.add('fasting');
    if (studied) areas.add('study');
    prayersLogged += prayers;
    prayerDays += prayers ? 1 : 0;
    verses += dayVerses;
    quranDays += quran ? 1 : 0;
    dhikrDays += remembered ? 1 : 0;
    studyDays += studied ? 1 : 0;
    movedDays += walked ? 1 : 0;
    healthDays += areas.has('health') ? 1 : 0;
    tasksDone += dayTasks;
    if (areas.size || planned) {
      rows.push({ date: day, areas: AREAS.filter((a) => areas.has(a)), prayers, quranVerses: dayVerses, tasksDone: dayTasks, routinePlanned: planned, routineKept: kept });
    }
  }

  const items = habits
    .filter((h) => h.planned || h.keptDays.length || h.partDays.length)
    .map((h) => ({ id: h.habit.id, name: h.habit.name, kind: h.habit.kind, unit: h.unitNow!.unit, ...(h.unitNow!.word ? { word: h.unitNow!.word } : null), planned: h.planned, kept: h.kept, amount: h.total, keptDays: h.keptDays, partDays: h.partDays, ...(h.habit.spans.some((s) => s.perWeek) ? { askedDays: h.askedDays } : null) }));
  const counts = (t: Tally) => t.list().map(({ id, name, count }) => ({ id, name, count }));
  const minutes = (t: Tally) => t.list().map(({ id, name, count }) => ({ id, name, minutes: count }));
  const daysOf = (t: Tally) => t.list('days').map(({ id, name, isDefault, days }) => ({ id, name, isDefault, days }));
  const orderOf = (name: string) => QURAN_ACTIVITIES.findIndex((a) => a.name === name);
  const highToLow = [5, 4, 3, 2, 1];

  return {
    startDate: start,
    endDate: end,
    days: rows,
    prayers: {
      logged: prayersLogged,
      days: prayerDays,
      byPrayer: FIVE.map((name) => ({ name, days: slotDays.get(name) ?? 0 })),
      byStatus: PRAYER_STATUSES.filter((s) => statuses.has(s.name)).map((s) => ({ ...s, count: statuses.get(s.name)! })),
      byLocation: places.list().map(({ id, name, isDefault, count }) => ({ id, name, isDefault, count })),
      byRating: highToLow.filter((r) => ratings.has(r)).map((rating) => ({ rating, count: ratings.get(rating)! })),
      other: otherPrayers.list(),
    },
    quran: {
      verses,
      days: quranDays,
      byActivity: [...activities]
        .sort(([a, n], [b, m]) => m - n || orderOf(a) - orderOf(b))
        .map(([name, v]) => ({ name, label: QURAN_ACTIVITIES.find((a) => a.name === name)?.label ?? name, verses: v })),
      bySurah: [...surahs].sort(([a, n], [b, m]) => m - n || a - b).map(([surahNumber, v]) => ({ surahNumber, surahName: book.surahName(surahNumber), verses: v })),
    },
    dhikr: { count: dhikrCount, days: dhikrDays, byType: counts(dhikr) },
    fasting: { count: fastCount, byType: counts(fasts) },
    charity: { count: giftCount, byType: counts(gifts) },
    study: { minutes: studyMinutes, sessions: studySessions, days: studyDays, bySubject: minutes(subjects) },
    skills: book.skills.flatMap((skill) => {
      const entries = (skillEntries.get(skill.id) ?? []).sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : a.at - b.at));
      const before = book.progressBefore(skill.id, start);
      // Listed if it moved in the range, or is in use and was there by its end
      const there = !skill.archived && (skill.at < Date.parse(`${end}T00:00:00.000Z`) + 86_400_000 || before !== null);
      if (!entries.length && !there) return [];
      return [
        {
          id: skill.id,
          name: skill.name,
          archived: skill.archived,
          progressBefore: before,
          firstProgress: entries[0]?.progress ?? null,
          lastProgress: entries[entries.length - 1]?.progress ?? null,
          entries: entries.length,
          topicsCovered: skill.topics.filter((t) => !t.pending).length,
          topicsTotal: skill.topics.length,
        },
      ];
    }),
    health: {
      days: healthDays,
      sleep: { nights: nightCount, typicalMinutes: median(slept), byQuality: highToLow.filter((q) => nights.has(q)).map((quality) => ({ quality, nights: nights.get(quality)! })) },
      movement: { minutes: movedMinutes, days: movedDays, byActivity: minutes(moved) },
      foods: daysOf(foods),
      fitrah: daysOf(fitrah),
    },
    tasks: { done: tasksDone },
    ...ownInsights(book.own ?? [], dates, (day) => book.day(day)),
    routine: { planned: items.reduce((n, r) => n + r.planned, 0), kept: items.reduce((n, r) => n + r.kept, 0), items },
    intentions: book.holds.flatMap((h) => {
      // From its first day (or the day it was made) to its last; with a first day and no last it still goes on
      const from = h.start ?? h.day;
      const to = h.end ?? (h.start ? end : h.day);
      if (from > end || to < start) return [];
      return [
        {
          id: h.id,
          intentionId: h.intention,
          name: book.named(h.intention)?.name ?? '',
          startDate: h.start,
          endDate: h.end,
          date: h.day,
          tasksDone: (doneFor.get(h.intention) ?? []).filter((d) => d >= from && d <= to).length,
        },
      ];
    }),
  };
}
