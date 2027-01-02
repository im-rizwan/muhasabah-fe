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
import { homesOf, othersOn } from '@/features/routine/versions';
import type { FoldItem, RoutineGroup } from './fold';

/** What stands in one part of Today: the main routine's things there, then what the person's own lists have for the day, and the other routines that are on. */
export interface PartOfToday {
  items: FoldItem[];
  /** Each of the others under its own name. */
  others: RoutineGroup[];
  /** Nothing at all stands there. */
  empty: boolean;
  /** Asked today and still to do. */
  left: number;
  /** Asked today, done or not. */
  of: number;
}

const ownDone = ({ item, logged }: DueRow, day: Day) => !isDue(item, day) || logged.length >= item.perDay;

/**
 * The routine and the lists, shared out over Today: worship with the prayers,
 * the Quran by itself and the rest under Routine. Each thing stands in one
 * place only (routine/ibadah.ts says which), also one that is in two
 * routines: with the main one, else with the first of the others.
 */
export function useParts({ today, answer, summary, routine, own }: { /** The day the page shows. */ today: Day; answer: DaySummary | undefined; /** With what is ticked and not sent yet. */ summary: DaySummary | undefined; routine: RoutineSheets; own: OwnSheets }): Record<TodayPart, PartOfToday> {
  const resolve = useServerIds();
  const habits = useMemo(() => routineOn(routine.items, today, summary), [routine.items, today, summary]);
  const thisWeek = weekStart(today) === weekStart(todayOf());
  const things = rowsOn(own.lists, today, answer);

  const on = othersOn(routine.calendar, today);
  const nameOf = (id: string | undefined) => on.find((o) => o.version.id === id)?.version.name;
  const homeOf = ({ item }: DayItem) => (item.onlyIn ? on.find((o) => homesOf(routine.calendar, item).some((v) => v.id === o.version.id))?.version : undefined);

  const habit = (row: DayItem, from?: string): FoldItem => ({
    id: resolve(row.item.id),
    done: row.credit.kept,
    draw: (divider) => <RoutineRow row={row} from={from} thisWeek={thisWeek} divider={divider} onMark={() => routine.toggle(row)} onPress={() => routine.openDay(row.item)} />,
  });
  const thing = (row: DueRow): FoldItem => ({ id: resolve(row.item.id), done: ownDone(row, today), draw: (divider) => <OwnRow row={row} own={own} divider={divider} showList /> });

  const part = (which: TodayPart): PartOfToday => {
    const here = habits.filter((r) => partOf(r.item) === which);
    // The Quran is one thing, whichever routine asks for it: it says from which, and has no headings
    const main = which === 'quran' ? here : here.filter((r) => !homeOf(r));
    const planned = (rows: readonly DayItem[]) => rows.filter((r) => r.credit.planned).map((r) => r.credit.kept);
    const others = on.flatMap(({ version }): RoutineGroup[] => {
      const its = here.filter((r) => !main.includes(r) && homeOf(r)?.id === version.id);
      const asked = planned(its);
      return its.length ? [{ id: resolve(version.id), name: version.name, items: its.map((r) => habit(r)), left: asked.filter((done) => !done).length, of: asked.length }] : [];
    });
    const listed = things.filter((r) => partOfList(r.list) === which);
    // What the week has enough of, and what was logged without being for today, was never waited for
    const asked = [...planned(here), ...listed.filter((r) => !r.list.archivedAt && isDue(r.item, today)).map((r) => ownDone(r, today))];
    return { items: [...main.map((r) => habit(r, nameOf(r.credit.span.versionId))), ...listed.map(thing)], others, empty: !here.length && !listed.length, left: asked.filter((done) => !done).length, of: asked.length };
  };
  return { ibadah: part('ibadah'), quran: part('quran'), routine: part('routine') };
}
