import type { RoutineItem } from '@/api/routine';
import type { RangeInsights } from '@/api/rhythm';
import type { SetDayVars } from '@/features/routine/mutations';
import type { QueuedMutation } from '@/sync/types';
import { emptyInsights } from '../__testutils__/insights';
import { ROUTINE_DAY, withPendingRoutine } from '../pending';

const today = '2026-12-14';
const quran: RoutineItem = {
  id: 'q', kind: 'QURAN', name: 'Quran', refId: null, part: 'ANY', sortOrder: 0, archivedAt: null, createdAt: '2026-11-01T00:00:00.000Z',
  spans: [{ startDate: '2026-11-01', endDate: null, unit: 'VERSES', target: 10, days: [0, 1, 2, 3, 4, 5, 6], prayers: [], steps: [] }],
};
const tick = (date: string, amount: number, total = amount): QueuedMutation =>
  ({ id: `${date}-${amount}`, ownerId: 'me', kind: ROUTINE_DAY, method: 'PUT', path: '', vars: { itemId: 'q', date, amount, total, steps: [], unit: 'VERSES', raise: true, kind: 'QURAN' } satisfies SetDayVars }) as unknown as QueuedMutation;

/** The server's answer: each day planned once it has gone by, and today once it is kept. */
function answer(start: string, end: string, keptDays: string[], planned: number): RangeInsights {
  const row = { id: 'q', name: 'Quran', kind: 'QURAN' as const, unit: 'VERSES' as const, planned, kept: keptDays.length, amount: 0, keptDays, partDays: [] };
  return {
    ...emptyInsights(start, end),
    days: keptDays.map((date) => ({ date, areas: ['quran'], prayers: 0, quranVerses: 0, tasksDone: 0, routinePlanned: 1, routineKept: 1 })),
    routine: { planned, kept: keptDays.length, items: [row] },
  };
}
const lay = (data: RangeInsights, ...entries: QueuedMutation[]) => withPendingRoutine(data, entries, [quran], 'me', (id) => id, today);
const day = (data: RangeInsights, date: string) => data.days.find((d) => d.date === date);

it('adds today to the plan with its tick, and takes it off again with it', () => {
  const ticked = lay(answer('2026-12-01', today, [], 13), tick(today, 10));
  expect(ticked.routine).toMatchObject({ planned: 14, kept: 1 });
  expect(day(ticked, today)).toMatchObject({ routinePlanned: 1, routineKept: 1 });
  const cleared = lay(answer('2026-12-01', today, [today], 14), tick(today, 0));
  expect(cleared.routine).toMatchObject({ planned: 13, kept: 0 });
  expect(day(cleared, today)).toMatchObject({ routinePlanned: 0, routineKept: 0 });
});

it('counts the last day of a month gone by once, as it was planned already', () => {
  const data = lay(answer('2026-11-01', '2026-11-30', [], 30), tick('2026-11-30', 10));
  expect(data.routine).toMatchObject({ planned: 30, kept: 1 });
});

it('knows what was logged elsewhere that day', () => {
  // 5 verses logged, then the circle pressed: the tick itself is only the other 5
  expect(lay(answer('2026-12-01', today, [], 13), tick('2026-12-13', 5, 10)).routine!.items[0]!.keptDays).toEqual(['2026-12-13']);
  // Kept by its logs, and one more counted on top: still kept
  expect(lay(answer('2026-12-01', today, ['2026-12-13'], 13), tick('2026-12-13', 1, 12)).routine).toMatchObject({ planned: 13, kept: 1 });
});

it('lets the last of a day’s ticks stand', () => {
  expect(lay(answer('2026-12-01', today, [], 13), tick('2026-12-13', 10), tick('2026-12-13', 0)).routine).toMatchObject({ kept: 0 });
});
