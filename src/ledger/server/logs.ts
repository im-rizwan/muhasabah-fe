import { z, type ZodType } from 'zod';
import type { Day } from '@/features/shared/dates';
import { CHOICES, surah, type ChoiceName, type ListName } from '../catalogue';
import { without, type AreaKey, type Ledger } from '../ledger';
import type { HoldRecord } from '../record';
import { spanOf } from '@/quran/places';
import { gone, made, notFound, ok, Refusal, route, wrong, type Route } from './answers';
import * as is from './checks';
import { choiceRow, intentionRow, listRow, ownIntention, putAway, skillRow, topicRow, usable } from './rows';
import type { Desk } from './desk';

/**
 * The 14 lists of what was logged. They all work the same way, so each is
 * described once: its address, its fields, and any rule of its own.
 */

/** An entry as it is kept, whatever area it's from. */
type Kept = Record<string, any> & { id: string; at: number; changed: number };

interface Field {
  /** Its name in a request. */
  as: string;
  /** Its name in the record. */
  to: string;
  check: ZodType;
  optional?: boolean;
  /** Left out of an answer when there is none: the server this stands in for never knew it. */
  later?: boolean;
  /** Refuses a value that doesn't stand for anything. `kept` is what the entry has now. */
  known?: (desk: Desk, value: any, kept: any, all: Record<string, any>) => void;
  /** What stands beside it in an answer: the whole item it names. */
  shown?: [as: string, row: (desk: Desk, value: any) => unknown];
  /** From what is sent to what is kept. */
  keep?: (value: any) => unknown;
}

interface Area {
  /** After /tracking. */
  at: string;
  key: AreaKey | 'holds';
  /** In the day's summary. */
  summary: string;
  one: string;
  many: string;
  fields: Field[];
  day?: ZodType;
  /** Rules over several fields. `was` is null for a new entry. */
  rule?: (desk: Desk, next: Kept, was: Kept | null, sent: Record<string, unknown>, day: Day, wasDay: Day | null) => void;
  /** What no longer holds once something else was sent. */
  tidy?: (next: Kept, sent: Record<string, unknown>) => Kept;
  /** Fields worked out from the others. */
  more?: (entry: Kept) => Record<string, unknown>;
}

const plain = (as: string, to: string, check: ZodType, optional = false): Field => ({ as, to, check, optional });
const item = (as: string, to: string, list: ListName, label: string, refusal: string, shown: string, optional = false): Field => ({
  as,
  to,
  check: is.id,
  optional,
  known: (desk, value, kept) => usable(desk, list, value, as, label, refusal, kept),
  shown: [shown, (desk, value) => listRow(desk, list, value)],
});
const choice = (as: string, to: string, name: ChoiceName, refusal: string, shown: string, optional = false): Field => ({
  as,
  to,
  check: is.id,
  optional,
  known: (_desk, value) => {
    if (!CHOICES[name].some((c) => c.id === value)) throw wrong(refusal);
  },
  shown: [shown, (_desk, value) => choiceRow(name, value)],
});
const intention = (optional: boolean): Field => ({
  as: 'intentionId',
  to: 'intention',
  check: is.id,
  optional,
  known: (desk, value, kept) => ownIntention(desk, value, kept),
  shown: ['intention', (desk, value) => intentionRow(desk, value)],
});
const whole = (min: number, max: number) => z.number().int().min(min).max(max);
const moment = (name: string) => z.string().datetime({ offset: true, message: `${name} must be a valid ISO 8601 datetime` });
const instant = (value: string) => new Date(value).toISOString();

const PRAYERS = ['FAJR', 'ZUHR', 'ASR', 'MAGHRIB', 'ISHA', 'JUMMAH'] as const;
/** Zuhr and Jumu'ah fill the same place in the day. */
const slot = (name: string) => (name === 'JUMMAH' ? 'ZUHR' : name);
const isFriday = (day: Day) => new Date(`${day}T00:00:00.000Z`).getUTCDay() === 5;
const LONGEST_SLEEP = 24 * 60 * 60 * 1000;
const noTwice = (practices: string[]) => new Set(practices).size === practices.length;

const AREAS: Area[] = [
  {
    at: 'prayers/daily', key: 'prayers', summary: 'dailyPrayers', one: 'Daily prayer log', many: 'Daily prayer logs',
    fields: [
      plain('prayerName', 'name', z.enum(PRAYERS)),
      choice('prayerStatusId', 'status', 'prayer-statuses', 'Invalid prayer status ID', 'prayerStatus'),
      item('prayerLocationId', 'place', 'prayer-locations', 'prayer location', 'Invalid prayer location ID', 'prayerLocation', true),
      plain('khushuRating', 'felt', whole(1, 5), true),
    ],
    rule: ({ ledger }, next, was, _sent, day, wasDay) => {
      if (was && was.name === next.name && day === wasDay) return;
      if (next.name === 'JUMMAH' && !isFriday(day)) throw wrong("Jumu'ah can only be logged on a Friday", 'JUMMAH_NOT_FRIDAY');
      const taken = ledger.days.get(day)?.prayers?.some((p) => p.id !== next.id && slot(p.name) === slot(next.name));
      if (!taken) return;
      const which = slot(next.name) === 'ZUHR' ? "Zuhr or Jumu'ah" : 'This prayer';
      throw new Refusal(409, `${which} is already logged for this date. Update the existing log instead.`, 'PRAYER_ALREADY_LOGGED');
    },
  },
  {
    at: 'prayers/other', key: 'otherPrayers', summary: 'otherPrayers', one: 'Other prayer log', many: 'Other prayer logs',
    fields: [item('otherPrayerTypeId', 'type', 'other-prayer-types', 'prayer type', 'Invalid other prayer type ID', 'otherPrayerType'), plain('rakahs', 'rakahs', whole(1, 12), true)],
    rule: (desk, next) => {
      const type = listRow(desk, 'other-prayer-types', next.type);
      if (type?.requiresRakahCount && next.rakahs === undefined) throw wrong(`${type.name} needs a rakah count`, 'RAKAHS_REQUIRED');
    },
  },
  {
    at: 'quran', key: 'quran', summary: 'quran', one: 'Quran log', many: 'Quran logs',
    fields: [
      plain('surahNumber', 'surah', whole(1, 114)),
      choice('quranActivityTypeId', 'how', 'quran-activity-types', 'Invalid Quran activity type ID', 'quranActivityType'),
      plain('versesCount', 'verses', z.number().int().min(1)),
      { ...plain('fromVerse', 'from', whole(1, 286), true), later: true },
      { ...plain('toVerse', 'to', whole(1, 286), true), later: true },
      plain('juzzNumber', 'juz', whole(1, 30), true),
    ],
    // Another surah or another count, without saying which verses: then that isn't known any more
    tidy: (next, sent) => ((sent.surahNumber !== undefined || sent.versesCount !== undefined) && sent.fromVerse === undefined && sent.toVerse === undefined ? (without(without(next, 'from'), 'to') as Kept) : next),
    rule: (_desk, next, was, sent) => {
      const { name, verseCount, juzStart, juzEnd } = surah(next.surah)!;
      if ((next.from ?? next.to) !== undefined && !spanOf(next.verses, next.from, next.to)) throw wrong('The first and last verse have to go together, and with how many that is', 'VERSES_NOT_THAT_MANY');
      if (next.to > verseCount) throw new Refusal(422, `${name} has ${verseCount} verses`, 'VERSES_EXCEED_SURAH', { verseCount });
      if ((!was || sent.surahNumber !== undefined || sent.versesCount !== undefined) && next.verses > verseCount) throw new Refusal(422, `${name} has ${verseCount} verses`, 'VERSES_EXCEED_SURAH', { verseCount });
      if ((!was || sent.surahNumber !== undefined || sent.juzzNumber !== undefined) && next.juz !== undefined && (next.juz < juzStart || next.juz > juzEnd)) {
        throw new Refusal(422, `${name} is in ${juzStart === juzEnd ? `juz ${juzStart}` : `juz ${juzStart} to ${juzEnd}`}`, 'JUZ_NOT_IN_SURAH', { juzStart, juzEnd });
      }
    },
    more: (entry) => ({ surahName: surah(entry.surah)?.name ?? '' }),
  },
  {
    at: 'dhikr', key: 'dhikr', summary: 'dhikr', one: 'Dhikr log', many: 'Dhikr logs',
    fields: [item('dhikrTypeId', 'type', 'dhikr-types', 'dhikr type', 'Invalid dhikr type ID', 'dhikrType'), plain('count', 'count', whole(1, 100_000))],
  },
  {
    at: 'fasting', key: 'fasting', summary: 'fasting', one: 'Fasting log', many: 'Fasting logs',
    fields: [item('fastingTypeId', 'type', 'fasting-types', 'fasting type', 'Invalid fasting type ID', 'fastingType')],
  },
  {
    at: 'charity', key: 'charity', summary: 'charity', one: 'Charity log', many: 'Charity logs',
    fields: [item('charityTypeId', 'type', 'charity-types', 'charity type', 'Invalid charity type ID', 'charityType')],
  },
  {
    at: 'islamic-study', key: 'study', summary: 'islamicStudy', one: 'Islamic study log', many: 'Islamic study logs',
    fields: [
      item('subjectId', 'subject', 'islamic-study-subjects', 'study subject', 'Invalid Islamic study subject ID', 'subject'),
      item('studyModeId', 'mode', 'study-modes', 'study mode', 'Invalid study mode ID', 'studyMode'),
      plain('durationMins', 'minutes', whole(1, 1440)),
    ],
  },
  {
    at: 'skills', key: 'skills', summary: 'skills', one: 'Skill progress log', many: 'Skill progress logs',
    fields: [
      {
        as: 'skillId', to: 'skill', check: is.id,
        known: ({ ledger }, value, kept) => {
          const skill = ledger.skills.get(value);
          if (!skill) throw wrong('Skill not found or not owned by user');
          if (skill.archived !== undefined && value !== kept) throw putAway('skillId', 'skill', value);
        },
        shown: ['skill', (desk, value) => skillRow(desk, value)],
      },
      { as: 'skillTopicId', to: 'topic', check: is.id, optional: true, shown: ['skillTopic', (desk, value) => topicRow(desk, value)] },
      plain('progress', 'progress', whole(0, 100)),
    ],
    // The topic it ends up with, also when only the skill changed: it can't be another skill's
    rule: ({ ledger }, next, was) => {
      if (next.topic === undefined) return;
      const topic = ledger.skills.get(next.skill)?.topics.find((t) => t.id === next.topic && (t.dropped === undefined || t.id === was?.topic));
      if (!topic) throw wrong('Skill topic does not belong to the specified skill');
      if (topic.archived !== undefined && topic.id !== was?.topic) throw putAway('skillTopicId', 'skill topic', topic.id);
    },
  },
  {
    at: 'fitness', key: 'movement', summary: 'fitness', one: 'Fitness log', many: 'Fitness logs',
    fields: [
      item('fitnessActivityId', 'activity', 'fitness-activities', 'fitness activity', 'Invalid fitness activity ID', 'fitnessActivity'),
      choice('fitnessIntensityId', 'effort', 'fitness-intensities', 'Invalid fitness intensity ID', 'fitnessIntensity', true),
      plain('quantity', 'quantity', whole(1, 1_000_000)),
      plain('quantityUnit', 'unit', z.enum(['minutes', 'km', 'laps', 'steps', 'reps']), true),
    ],
  },
  {
    at: 'nutrition', key: 'food', summary: 'nutrition', one: 'Nutrition log', many: 'Nutrition logs',
    fields: [item('nutritionFoodId', 'food', 'nutrition-foods', 'food', 'Invalid nutrition food ID', 'nutritionFood'), plain('quantity', 'quantity', z.string().max(50), true)],
  },
  {
    at: 'sleep', key: 'sleep', summary: 'sleep', one: 'Sleep log', many: 'Sleep logs',
    fields: [{ as: 'bedtime', to: 'bed', check: moment('bedtime'), keep: instant }, { as: 'wakeupTime', to: 'up', check: moment('wakeupTime'), keep: instant }, plain('sleepQuality', 'quality', whole(1, 5), true)],
    rule: ({ ledger }, next, was, sent) => {
      const length = Date.parse(next.up) - Date.parse(next.bed);
      if (length <= 0) throw wrong('Wake up time must be after bedtime');
      if (length > LONGEST_SLEEP) throw wrong('A night of sleep can be at most 24 hours');
      if (was && !sent.bedtime && !sent.wakeupTime) return;
      const [other] = ledger
        .entries('sleep')
        .map((s) => s.entry)
        .filter((s) => s.id !== next.id && s.bed < next.up && s.up > next.bed)
        .sort((a, b) => (a.bed < b.bed ? -1 : 1));
      if (other) throw new Refusal(409, 'This sleep overlaps another sleep log. Change the times or update the existing log instead.', 'SLEEP_OVERLAP', { conflictingLogId: other.id, bedtime: other.bed, wakeupTime: other.up });
    },
  },
  {
    at: 'fitrah-practices', key: 'fitrah', summary: 'fitrahPractices', one: 'Fitrah practice log', many: 'Fitrah practice logs',
    fields: [
      {
        as: 'practices', to: 'practices', check: z.array(is.id).min(1, 'At least one practice must be provided').refine(noTwice, 'practices must not contain duplicate IDs'),
        known: (desk, value: string[], kept: string[] | undefined) => {
          for (const id of value) usable(desk, 'fitrah-practices', id, 'practices', 'fitrah practice', `Invalid fitrah practice ID: ${id}`, kept?.includes(id) ? id : undefined);
        },
      },
    ],
  },
  {
    at: 'intentions', key: 'holds', summary: 'intentions', one: 'Intention log', many: 'Intention logs',
    fields: [intention(false), plain('startDate', 'start', is.day(), true), plain('endDate', 'end', is.day(), true)],
    rule: (_desk, next) => {
      if (next.start && next.end && next.end < next.start) throw wrong('endDate must be on or after startDate');
    },
  },
  {
    at: 'tasks', key: 'tasks', summary: 'tasks', one: 'Task', many: 'Tasks', day: is.taskDay,
    fields: [
      plain('title', 'title', z.string().trim().min(1).max(200)),
      intention(true),
      choice('taskPriorityId', 'priority', 'task-priorities', 'Invalid task priority ID', 'taskPriority', true),
      choice('taskStatusId', 'status', 'task-statuses', 'Invalid task status ID', 'taskStatus', true),
    ],
  },
];

// ── Where an area's entries are ──────────────────────────────────────────────

/** A hold covers days, so it has a record of its own; everything else is in its day. */
const find = (ledger: Ledger, area: Area, id: string): { day: Day; entry: Kept } | null => {
  if (area.key !== 'holds') return ledger.find(area.key, id) as { day: Day; entry: Kept } | null;
  const hold = ledger.holds.get(id);
  return hold ? { day: hold.day, entry: hold as unknown as Kept } : null;
};
/** An open one is still going; one with no days of its own covers the day it was made. */
export const holdTouches = (h: HoldRecord, from?: Day, to?: Day) => (!to || (h.start ?? h.day) <= to) && (!from || (h.end ? h.end >= from : h.start ? true : h.day >= from));
const listed = (ledger: Ledger, area: Area, from?: Day, to?: Day): { day: Day; entry: Kept }[] =>
  area.key !== 'holds'
    ? (ledger.entries(area.key, from, to) as { day: Day; entry: Kept }[])
    : ledger.holds
        .values()
        .filter((h) => holdTouches(h, from, to))
        .map((h) => ({ day: h.day, entry: h as unknown as Kept }))
        .reverse()
        .sort((a, b) => (a.day !== b.day ? (a.day < b.day ? 1 : -1) : b.entry.at - a.entry.at));

const isoDay = (day: Day) => `${day}T00:00:00.000Z`;

/** An entry as the server answers it: its own fields, and the whole of every item it names. */
function rowOf(desk: Desk, area: Area, day: Day, entry: Kept): Record<string, unknown> {
  const row: Record<string, unknown> = {
    id: entry.id, userId: desk.userId, date: isoDay(day), notes: entry.notes ?? null,
    createdAt: new Date(entry.at).toISOString(), updatedAt: new Date(entry.changed).toISOString(), ...area.more?.(entry),
  };
  for (const field of area.fields) {
    const value = entry[field.to];
    if (field.later && value === undefined) continue;
    row[field.as] = value ?? null;
    if (field.shown) row[field.shown[0]] = value === undefined ? null : field.shown[1](desk, value);
  }
  if (area.key === 'fitrah') row.practices = (entry.practices as string[]).map((practiceId) => ({ id: `${entry.id}_${practiceId}`, logId: entry.id, practiceId, practice: listRow(desk, 'fitrah-practices', practiceId) }));
  if (area.key === 'holds') for (const field of ['startDate', 'endDate']) row[field] = row[field] === null ? null : isoDay(row[field] as Day);
  return row;
}

// ── The five requests of each ────────────────────────────────────────────────

function routesOf(desk: Desk, area: Area): Route[] {
  const { ledger } = desk;
  const own = (id: string) => {
    const found = find(ledger, area, id);
    if (!found) throw notFound(area.one);
    return found;
  };
  const save = (day: Day, entry: Kept) => {
    if (area.key === 'holds') ledger.holds.set(entry.id, { ...entry, day } as unknown as HoldRecord);
    else ledger.write(area.key, day, entry as never);
    return rowOf(desk, area, day, entry);
  };
  /** The entry with what was sent put in: a null takes a field away, one left out stays. */
  const merged = (base: Kept, sent: Record<string, unknown>): Kept => {
    let next = base;
    for (const { as, to, keep = (v: unknown) => v } of [...area.fields, { as: 'notes', to: 'notes' } as Field]) {
      const value = sent[as];
      if (value === null) next = without(next, to) as Kept;
      else if (value !== undefined) next = { ...next, [to]: keep(value) };
    }
    return next;
  };
  const know = (sent: Record<string, unknown>, was: Kept | null) => {
    for (const { as, to, known } of area.fields) if (known && sent[as] !== undefined && sent[as] !== null) known(desk, sent[as], was?.[to], sent);
  };
  const day = area.day ?? is.loggedDay;
  const create = z.object({ ...Object.fromEntries(area.fields.map((f) => [f.as, f.optional ? f.check.optional() : f.check])), date: day, notes: is.notes.optional() });
  const update = z.object({ ...Object.fromEntries(area.fields.map((f) => [f.as, f.optional ? f.check.nullable().optional() : f.check.optional()])), date: day.optional(), notes: is.notes.nullable().optional() });
  const at = `/tracking/${area.at}` as const;

  return [
    route(`GET ${at}`, { query: is.page }, ({ query: { page, limit, startDate, endDate } }) => {
      const all = listed(ledger, area, startDate, endDate);
      const items = all.slice((page - 1) * limit, page * limit).map((f) => rowOf(desk, area, f.day, f.entry));
      return ok({ items, total: all.length, page, totalPages: Math.ceil(all.length / limit), limit }, `${area.many} retrieved successfully`);
    }),
    route(`GET ${at}/{id}`, { path: is.withId }, ({ path }) => {
      const { day: on, entry } = own(path.id!);
      return ok(rowOf(desk, area, on, entry), `${area.one} retrieved successfully`);
    }),
    route(`POST ${at}`, { body: create }, ({ body, key }) => {
      const id = desk.newId(key);
      const already = key ? find(ledger, area, id) : null;
      if (already) return made(rowOf(desk, area, already.day, already.entry), `${area.one} created successfully`);
      know(body, null);
      const now = desk.now();
      const entry = merged({ id, at: now, changed: now }, body);
      area.rule?.(desk, entry, null, body, body.date, null);
      return made(save(body.date, entry), `${area.one} created successfully`);
    }),
    route(`PUT ${at}/{id}`, { path: is.withId, body: update }, ({ path, body }) => {
      const { day: was, entry } = own(path.id!);
      know(body, entry);
      const sent = { ...merged(entry, body), changed: desk.now() };
      const next = area.tidy?.(sent, body) ?? sent;
      const on = body.date ?? was;
      area.rule?.(desk, next, entry, body, on, was);
      return ok(save(on, next), `${area.one} updated successfully`);
    }),
    route(`DELETE ${at}/{id}`, { path: is.withId }, ({ path }) => {
      own(path.id!);
      if (area.key === 'holds') ledger.holds.drop(path.id!, desk.now());
      else ledger.remove(area.key, path.id!, desk.now());
      return gone;
    }),
  ];
}

/** A day's entries of every area, oldest first, as the day's summary holds them. */
export const dayRows = (desk: Desk, day: Day): Record<string, unknown[]> =>
  Object.fromEntries(
    AREAS.map((area) => [
      area.summary,
      (area.key === 'holds' ? listed(desk.ledger, area, day, day) : ((desk.ledger.days.get(day)?.[area.key] ?? []) as unknown as Kept[]).map((entry) => ({ day, entry })))
        .sort((a, b) => a.entry.at - b.entry.at)
        .map((f) => rowOf(desk, area, f.day, f.entry)),
    ]),
  );
/** What the days' summary calls each area, in the server's order. */
export const SUMMARY_KEYS = AREAS.filter((a) => a.key !== 'holds').map((a) => [a.key as AreaKey, a.summary] as const);

export const logRoutes = (desk: Desk): Route[] => AREAS.flatMap((area) => routesOf(desk, area));
