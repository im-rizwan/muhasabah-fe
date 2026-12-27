import type { Day } from '@/features/shared/dates';
import { doneBefore, isWeekly, weekOf } from '../calendar';
import { surah } from '../catalogue';
import { creditOf } from '../credit';
import { rangeInsights, type Book } from '../insights';
import { AREA_KEYS, type Ledger } from '../ledger';
import type { HoldPlan, Named } from '../record';
import { ok, route, type Route } from './answers';
import * as is from './checks';
import type { Desk } from './desk';
import { dayRows, SUMMARY_KEYS } from './logs';
import { inOrder, ownRow } from './own';
import { z } from 'zod';

/** What Today and Rhythm ask for: a day, the counts of many, and the reports. */

/** The records as the counting reads them. */
export function bookOf(ledger: Ledger): Book {
  const names = new Map<string, Named | undefined>();
  const start = (h: HoldPlan) => h.start ?? '9999'; // One with no first day comes last, as in the server's order
  let progress: { day: Day; at: number; skill: string; progress: number }[] | null = null;
  return {
    day: ledger.days.get,
    named: (id) => {
      if (!names.has(id)) names.set(id, ledger.named(id));
      return names.get(id);
    },
    surahName: (n) => surah(n)?.name ?? '',
    habits: ledger.habits.values().map(ledger.real).sort((a, b) => a.order - b.order || a.at - b.at),
    skills: ledger.skills
      .values()
      .sort((a, b) => a.at - b.at)
      .map((s) => ({ id: s.id, name: s.name, archived: s.archived !== undefined, at: s.at, topics: s.topics.filter((t) => t.archived === undefined).map((t) => ({ pending: t.pending })) })),
    progressBefore: (skill, before) => {
      progress ??= ledger.entries('skills').map(({ day, entry }) => ({ day, at: entry.at, skill: entry.skill, progress: entry.progress }));
      return progress.find((p) => p.skill === skill && p.day < before)?.progress ?? null;
    },
    holds: ledger.holds
      .values()
      .map((h) => ({ id: h.id, intention: h.intention, start: h.start ?? null, end: h.end ?? null, day: h.day, at: h.at }))
      .sort((a, b) => (start(a) !== start(b) ? (start(a) < start(b) ? -1 : 1) : a.day !== b.day ? (a.day < b.day ? -1 : 1) : a.at - b.at)),
    own: inOrder(ledger.owns.values()),
  };
}

/** The first day anything was done on. A task can be planned ahead, so only one that's done counts. */
export function firstDay(ledger: Ledger): Day | null {
  let first: Day | null = null;
  for (const day of ledger.days.ids()) {
    if (first !== null && day >= first) continue;
    const record = ledger.days.get(day)!;
    if (AREA_KEYS.some((key) => (key === 'tasks' ? record.tasks?.some((t) => t.status === 'COMPLETED') : record[key]?.length)) || record.ticks) first = day;
  }
  return first;
}

/** What was logged in the person's own lists, oldest first. */
function ownOf(ledger: Ledger, date: Day) {
  const rows = ledger.days.get(date)?.own ?? [];
  return rows.length ? { own: [...rows].sort((a, b) => a.at - b.at).map((e) => ownRow(date, e)) } : null;
}

/** Where the week stands for what is asked so many times a week. */
function weeksOf(ledger: Ledger, date: Day) {
  const weeks = ledger.habits.values().flatMap((h) => {
    const { spans } = ledger.real(h);
    if (!isWeekly(spans, date)) return [];
    const kept = (day: Day) => {
      const record = ledger.days.get(day);
      return !!creditOf({ ...h, spans }, day, record, record?.ticks?.[h.id])?.kept;
    };
    // Also on a day that isn't of such a week (Travel, excused): the rest of the week goes on from what was done
    return [{ itemId: h.id, ...(weekOf({ ...h, spans }, date, kept) ?? { before: doneBefore(spans, date, kept), of: 0, due: 0, after: 0 }) }];
  });
  return weeks.length ? { weeks } : null;
}

export function dayRoutes(desk: Desk): Route[] {
  const { ledger } = desk;
  return [
    route('GET /tracking/summary', { query: z.object({ date: is.day() }) }, ({ query: { date } }) =>
      ok(
        {
          date,
          ...dayRows(desk, date),
          routine: Object.entries(ledger.days.get(date)?.ticks ?? {})
            .sort(([, a], [, b]) => (a.changed ?? 0) - (b.changed ?? 0))
            .map(([itemId, { amount, unit, steps }]) => ({ itemId, amount, unit, steps, date })),
          ...ownOf(ledger, date),
          ...weeksOf(ledger, date),
        },
        'Day summary retrieved successfully',
      ),
    ),
    route('GET /tracking/summary/days', { query: is.range }, ({ query: { startDate, endDate } }) => {
      const days = ledger.days
        .ids()
        .filter((d) => d >= startDate && d <= endDate)
        .sort()
        .map((date) => {
          const record = ledger.days.get(date)!;
          const counts: Record<string, number> = {};
          for (const [key, name] of SUMMARY_KEYS) if (record[key]?.length) counts[name] = record[key].length;
          const ticks = Object.keys(record.ticks ?? {}).length;
          if (ticks) counts.routine = ticks;
          if (record.own?.length) counts.own = record.own.length;
          return { date, total: Object.values(counts).reduce((a, b) => a + b, 0), counts };
        })
        .filter((d) => d.total);
      return ok({ startDate, endDate, days }, 'Days summary retrieved successfully');
    }),
    route('GET /tracking/summary/insights', { query: is.insightRange }, ({ query: { startDate, endDate, today } }) => ok(rangeInsights(bookOf(ledger), startDate, endDate, today ?? null), 'Range insights retrieved successfully')),
    route('GET /tracking/summary/first-day', {}, () => ok({ date: firstDay(ledger) }, 'First day retrieved successfully')),
  ];
}
