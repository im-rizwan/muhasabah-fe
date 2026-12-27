import type { InsightArea, RangeInsights } from '@/api/rhythm';
import type { RoutineItem, RoutineKind } from '@/api/routine';
import { spanOn } from '@/features/routine/credit';
import type { SetDayVars } from '@/features/routine/mutations';
import type { QueuedMutation } from '@/sync/types';
import type { InsightDay } from './shades';
<<<<<<< HEAD
import { fallsOn } from '@/ledger/falls';
=======
import { asksOn } from '@/ledger/falls';
>>>>>>> feat/own-lists
import type { Day } from './dates';

/**
 * This device's logs that haven't reached the server yet, laid over a range's
 * days, so a day logged here shows on the calendar at once, offline too
 * (RH-Offline: "Showing what's on this device"). Only new logs count: an
 * edit or a removal waits for the server's answer. A daily prayer logged as
 * not prayed counts for nothing, as on the server; a task waits until the
 * server says it's done.
 */

const AREA_OF_PATH: Record<string, InsightArea> = {
  '/tracking/prayers/daily': 'prayer',
  '/tracking/prayers/other': 'prayer',
  '/tracking/quran': 'quran',
  '/tracking/dhikr': 'dhikr',
  '/tracking/fasting': 'fasting',
  '/tracking/charity': 'charity',
  '/tracking/islamic-study': 'study',
  '/tracking/skills': 'skills',
  '/tracking/sleep': 'health',
  '/tracking/fitness': 'health',
  '/tracking/nutrition': 'health',
  '/tracking/fitrah-practices': 'health',
};

const AREA_ORDER: InsightArea[] = ['prayer', 'quran', 'dhikr', 'fasting', 'charity', 'study', 'skills', 'health', 'tasks'];
const SLOT = (name: unknown) => (name === 'JUMMAH' ? 'ZUHR' : String(name));

type Body = { date?: unknown; prayerName?: unknown; prayerStatusId?: unknown; versesCount?: unknown };

/** What a queued write adds to a range, or null when it adds nothing there. */
function counted(
  e: QueuedMutation,
  start: Day,
  end: Day,
  isMissed: (statusId: string) => boolean,
  ownerId: string | null,
): { area: InsightArea; date: Day; body: Body } | null {
  if (e.method !== 'POST' || e.ownerId !== ownerId) return null;
  const area = AREA_OF_PATH[e.path];
  const body = (e.body ?? {}) as Body;
  const date = typeof body.date === 'string' ? body.date.slice(0, 10) : null;
  if (!area || !date || date < start || date > end) return null;
  if (e.path === '/tracking/prayers/daily' && typeof body.prayerStatusId === 'string' && isMissed(body.prayerStatusId)) return null;
  return { area, date, body };
}

/**
 * How many of these writes withPending would lay over the range. Rhythm's
 * unsent note passes only the writes still queued (not those sent and not yet
 * read back, which the calendar still shows).
 */
export function pendingCount(
  entries: readonly QueuedMutation[],
  start: Day,
  end: Day,
  isMissed: (statusId: string) => boolean,
  ownerId: string | null,
): number {
  return entries.filter((e) => counted(e, start, end, isMissed, ownerId) !== null).length;
}

/**
 * `days` with the queued creates dated `start` to `end` added. `isMissed`
 * tells a "not prayed" status id from the others (the device's copy of the
 * statuses). Only the signed-in account's writes count. Returns `days` itself when nothing queued falls in the range.
 */
export function withPending(
  days: readonly InsightDay[],
  entries: readonly QueuedMutation[],
  start: Day,
  end: Day,
  isMissed: (statusId: string) => boolean,
  ownerId: string | null,
): readonly InsightDay[] {
  const extra = new Map<Day, { areas: Set<InsightArea>; slots: Set<string>; verses: number }>();
  for (const e of entries) {
    const hit = counted(e, start, end, isMissed, ownerId);
    if (!hit) continue;
    const { area, date, body } = hit;
    const acc = extra.get(date) ?? { areas: new Set(), slots: new Set(), verses: 0 };
    acc.areas.add(area);
    if (e.path === '/tracking/prayers/daily') acc.slots.add(SLOT(body.prayerName));
    if (area === 'quran' && typeof body.versesCount === 'number') acc.verses += body.versesCount;
    extra.set(date, acc);
  }
  if (extra.size === 0) return days;

  const byDay = new Map(days.map((d) => [d.date, d]));
  for (const [date, acc] of extra) {
    const was = byDay.get(date);
    const areas = new Set<InsightArea>([...(was?.areas ?? []), ...acc.areas]);
    byDay.set(date, {
      date,
      areas: AREA_ORDER.filter((a) => areas.has(a)),
      // The server's count may already hold some of these slots: never more than five
      prayers: Math.min(5, Math.max(was?.prayers ?? 0, acc.slots.size)),
      quranVerses: (was?.quranVerses ?? 0) + acc.verses,
      tasksDone: was?.tasksDone ?? 0,
      routinePlanned: was?.routinePlanned,
      routineKept: was?.routineKept,
    });
  }
  return [...byDay.values()].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
}

// ── The routine ──────────────────────────────────────────────────────────────

/** Where a thing in the routine shows on the calendar (the server's rule, insights.ts). */
const AREA_OF_KIND: Record<RoutineKind, InsightArea> = {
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

/** The write that ticks something in the routine on a day (routine/mutations.ts). */
export const ROUTINE_DAY = 'routine.day.set';

type Row = NonNullable<RangeInsights['routine']>['items'][number];

/**
 * The range with this device's unsent ticks on it: their days show done, the
 * routine's counts move, and the day has its area. The last tick of a day is
 * the one that stands, as on the server, and it says itself how much was done
 * in all, what was logged elsewhere included. Returns `data` itself when there are
 * none in the range.
 */
export function withPendingRoutine(
  data: RangeInsights,
  entries: readonly QueuedMutation[],
  items: readonly RoutineItem[],
  ownerId: string | null,
  resolve: (id: string) => string,
  today: Day,
): RangeInsights {
  const last = new Map<string, SetDayVars>();
  for (const e of entries) {
    if (e.kind !== ROUTINE_DAY || e.ownerId !== ownerId) continue;
    const v = e.vars as SetDayVars;
    if (v.date < data.startDate || v.date > data.endDate) continue;
    last.set(`${resolve(v.itemId)}|${v.date}`, v);
  }
  if (last.size === 0) return data;

  const rows = new Map<string, Row>((data.routine?.items ?? []).map((r) => [r.id, r]));
  const days = new Map(data.days.map((d) => [d.date, d]));
  for (const v of last.values()) {
    const id = resolve(v.itemId);
    const item = items.find((i) => resolve(i.id) === id);
    const span = item && spanOn(item, v.date);
    if (!item || !span) continue;
    const amount = v.total;
    const kept = amount >= span.target;
    const row = rows.get(id) ?? { id, name: item.name, kind: item.kind, unit: span.unit, planned: 0, kept: 0, amount: 0, keptDays: [], partDays: [] };
    const was = row.keptDays.includes(v.date);
<<<<<<< HEAD
    const planned = !span.excused && fallsOn(span, v.date);
=======
    const planned = asksOn(item.kind, span, v.date);
>>>>>>> feat/own-lists
    const change = kept === was ? 0 : kept ? 1 : -1;
    // Today counts as planned only while it is kept (the server's rule): it joins, or leaves again, with the tick
    const joins = planned && v.date === today ? change : 0;
    const without = (list: string[]) => list.filter((d) => d !== v.date);
    rows.set(id, {
      ...row,
      planned: Math.max(0, row.planned + joins),
      kept: planned ? Math.max(0, row.kept + change) : row.kept,
      keptDays: kept ? [...without(row.keptDays), v.date].sort() : without(row.keptDays),
      partDays: !kept && amount > 0 ? [...without(row.partDays), v.date].sort() : without(row.partDays),
    });
    const day = days.get(v.date) ?? { date: v.date, areas: [], prayers: 0, quranVerses: 0, tasksDone: 0 };
    const area = AREA_OF_KIND[item.kind];
    days.set(v.date, {
      ...day,
      areas: amount > 0 && !day.areas.includes(area) ? AREA_ORDER.filter((a) => a === area || day.areas.includes(a)) : day.areas,
      routinePlanned: Math.max(0, (day.routinePlanned ?? 0) + joins),
      routineKept: Math.max(0, (day.routineKept ?? 0) + (planned ? change : 0)),
    });
  }
  const all = [...rows.values()];
  return {
    ...data,
    days: [...days.values()].sort((a, b) => (a.date < b.date ? -1 : 1)),
    routine: { planned: all.reduce((n, r) => n + r.planned, 0), kept: all.reduce((n, r) => n + r.kept, 0), items: all },
  };
}
