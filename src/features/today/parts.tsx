import { useMemo } from 'react';
import type { DaySummary } from '@/api/tracking-summary';
import { useServerIds } from '@/features/growth/shared/useServerIds';
import { isDue, rowsOn, type DueRow } from '@/features/own/logic';
import { OwnRow } from '@/features/own/ui/OwnLists';
import type { OwnSheets } from '@/features/own/ui/useOwnSheets';
import { partOf, partOfList, type TodayPart } from '@/features/routine/ibadah';
import { routineOn, type DayItem } from '@/features/routine/logic';
import { RoutineRow } from '@/features/routine/ui/RoutineList';
import type { RoutineSheets } from '@/features/routine/ui/useRoutineSheets';
import { today as todayOf, weekStart, type Day } from '@/features/shared/dates';
import type { FoldItem } from './fold';

/** What stands in one part of Today: the routine's things there, then what the person's own lists have for the day. */
export interface PartOfToday {
  items: FoldItem[];
  /** Asked today and still to do. */
  left: number;
  /** Asked today, done or not. */
  of: number;
}

const ownDone = ({ item, logged }: DueRow, day: Day) => !isDue(item, day) || logged.length >= item.perDay;

/**
 * The routine and the lists, shared out over Today: worship with the prayers,
 * the Quran by itself and the rest under Routine. Each thing stands in one
 * place only (routine/ibadah.ts says which).
 */
export function useParts({ today, answer, summary, routine, own }: { /** The day the page shows. */ today: Day; answer: DaySummary | undefined; /** With what is ticked and not sent yet. */ summary: DaySummary | undefined; routine: RoutineSheets; own: OwnSheets }): Record<TodayPart, PartOfToday> {
  const resolve = useServerIds();
  const habits = useMemo(() => routineOn(routine.items, today, summary), [routine.items, today, summary]);
  const thisWeek = weekStart(today) === weekStart(todayOf());
  const things = rowsOn(own.lists, today, answer);

  const habit = (row: DayItem): FoldItem => ({
    id: resolve(row.item.id),
    done: row.credit.kept,
    draw: (divider) => <RoutineRow row={row} thisWeek={thisWeek} divider={divider} onMark={() => routine.toggle(row)} onPress={() => routine.openDay(row.item)} />,
  });
  const thing = (row: DueRow): FoldItem => ({ id: resolve(row.item.id), done: ownDone(row, today), draw: (divider) => <OwnRow row={row} own={own} divider={divider} showList /> });

  const part = (which: TodayPart): PartOfToday => {
    const mine = habits.filter((r) => partOf(r.item) === which);
    const listed = things.filter((r) => partOfList(r.list) === which);
    // What the week has enough of, and what was logged without being for today, was never waited for
    const asked = [...mine.filter((r) => r.credit.planned).map((r) => r.credit.kept), ...listed.filter((r) => !r.list.archivedAt && isDue(r.item, today)).map((r) => ownDone(r, today))];
    return { items: [...mine.map(habit), ...listed.map(thing)], left: asked.filter((done) => !done).length, of: asked.length };
  };
  return { ibadah: part('ibadah'), quran: part('quran'), routine: part('routine') };
}
