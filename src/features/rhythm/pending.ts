import type { InsightArea } from '@/api/rhythm';
import type { QueuedMutation } from '@/sync/types';
import type { InsightDay } from './shades';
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
    if (e.method !== 'POST' || e.ownerId !== ownerId) continue;
    const area = AREA_OF_PATH[e.path];
    const body = (e.body ?? {}) as Body;
    const date = typeof body.date === 'string' ? body.date.slice(0, 10) : null;
    if (!area || !date || date < start || date > end) continue;
    if (e.path === '/tracking/prayers/daily' && typeof body.prayerStatusId === 'string' && isMissed(body.prayerStatusId)) continue;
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
    });
  }
  return [...byDay.values()].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
}
