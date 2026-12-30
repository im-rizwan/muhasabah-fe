import { memo, useEffect, useMemo } from 'react';
import { usePlan } from '@/features/growth/intentions/ui/usePlan';
import { statusOf } from '@/features/growth/intentions/logic';
import { useTaskStatuses, useTasksOn } from '@/features/growth/intentions/queries';
import { useServerIds } from '@/features/growth/shared/useServerIds';
import { rowsOn } from '@/features/own/logic';
import { useOwnSheets } from '@/features/own/ui/useOwnSheets';
import { usePrayerTimesConfig } from '@/features/prayer-times/queries';
import { routineOn } from '@/features/routine/logic';
import { useRoutineSheets } from '@/features/routine/ui/useRoutineSheets';
import { useDayForRoutine } from '@/features/routine/useDayForRoutine';
import { excusedOn } from '@/features/routine/versions';
import { usePrayerStatuses } from '@/features/shared/prayer-statuses';
import { useAuthStore } from '@/store/auth';
import { isFriday, longDay } from './date';
import { dayPieces, ownThings, routineThings, type DayPiece, type DayThing } from './day-pieces';
import { usePendingLogs, useLogsState } from './DayPrayers';
import { usePrayerLogging } from './PrayerSheets';
import { buildDay, fridayPrayer, rowWords } from './prayers';
import { useDaySummary } from './queries';
import { timesForDay } from './SalahDay';

export interface PastPieces {
  day: string;
  pieces: DayPiece[];
}

/**
 * A day gone by, for the bar on Today: its things as pieces, and the sheets
 * they open. Everything in it works as it does today, except that nothing is
 * moved about any more. It draws nothing itself, and tells what it has.
 */
export const PastDay = memo(function PastDay({ day, onPieces }: { day: string; onPieces: (past: PastPieces) => void }) {
  const user = useAuthStore((s) => s.user);
  const summary = useDaySummary(day);
  const logs = useLogsState(summary);
  const known = logs === 'known';
  const pendingLogs = usePendingLogs(day, known);
  const statuses = usePrayerStatuses();
  const config = usePrayerTimesConfig();
  const times = useMemo(() => timesForDay(day, config.data, user), [day, config.data, user]);
  const prayers = useMemo(
    () => buildDay({ day, times, logs: summary.data ? (summary.data.dailyPrayers ?? []) : pendingLogs, friday: isFriday(day) ? fridayPrayer(user?.sex) : null, now: null, statusNames: statuses.nameOf }),
    [day, times, summary.data, pendingLogs, user?.sex, statuses.nameOf]
  );
  const logging = usePrayerLogging(day, prayers, longDay(day), known);
  const routineDay = useDayForRoutine(day, summary.data);
  const routine = useRoutineSheets(day, summary.data);
  const own = useOwnSheets(day, summary.data);
  const plan = usePlan();
  const tasks = useTasksOn(day).data;
  const statusRefs = useTaskStatuses().data;
  const resolve = useServerIds();
  const excused = excusedOn(routine.calendar, day);
  const pieces = dayPieces({
    day,
    onAnswer: logging.answer,
    prayers: excused ? [] : prayers,
    words: rowWords(prayers, null, null),
    onPrayer: logging.onMark,
    onOpenPrayer: logging.onRowPress,
    things: [
      ...routineThings(routineOn(routine.items, day, routineDay), resolve, routine.toggle, (r) => routine.openDay(r.item), routine.byHand),
      ...ownThings(rowsOn(own.lists, day, summary.data), day, resolve, own.toggle, (r) => own.openThing(r.list, r.item), own.byHand),
      ...(tasks ?? []).map((t): DayThing => {
        const done = statusOf(t, statusRefs) === 'done';
        return { id: resolve(t.id), name: t.title, part: 'ANY', amount: done ? 1 : 0, done, words: null, onPress: () => plan.toggleTask(t, true), onOpen: () => plan.openTask(t), hand: plan.byHand(t) };
      }),
    ],
  }).map((p) => ({ ...p, moves: false }));
  const ready = logs !== 'loading' && routine.known;
  // What a press does is made anew with every change, so it is told after each: the page above doesn't draw this one again for it
  useEffect(() => {
    if (ready) onPieces({ day, pieces });
  });
  return (
    <>
      {logging.sheets}
      {routine.sheets}
      {own.sheets}
      {plan.sheets}
    </>
  );
});
