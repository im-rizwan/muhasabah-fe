import { useQuery } from '@tanstack/react-query';
import { Redirect, router } from 'expo-router';
import { useMemo } from 'react';
import { View } from 'react-native';
import { trackingSummaryApi, trackingSummaryKeys } from '@/api/tracking-summary';
import { SettingsScreen } from '@/components/layout/SettingsScreen';
import { EmptyState } from '@/components/ui/EmptyState';
import { ListGroup, ListRow } from '@/components/ui/ListGroup';
import { QuickLog } from '@/components/ui/QuickLog';
import { SectionTitle } from '@/components/ui/SectionTitle';
import { Text } from '@/components/ui/Text';
import { holdSpanLabel } from '@/features/growth/intentions/logic';
import { useHoldsOn, useTasksOn } from '@/features/growth/intentions/queries';
import { TaskList } from '@/features/growth/intentions/ui/TaskList';
import { usePlan } from '@/features/growth/intentions/ui/usePlan';
import { goBackOr } from '@/features/navigation';
import { OwnDay } from '@/features/own/ui/OwnLists';
import { useOwnSheets } from '@/features/own/ui/useOwnSheets';
import { useGoals } from '@/features/routine/queries';
import { ICON_OF, routineOn } from '@/features/routine/logic';
import { RoutineList } from '@/features/routine/ui/RoutineList';
import { useRoutineSheets } from '@/features/routine/ui/useRoutineSheets';
import { useDayForRoutine } from '@/features/routine/useDayForRoutine';
import { canLogOn } from '@/features/shared/dayOne';
import { hijriLabel } from '@/features/shared/hijri';
import { LoadError } from '@/features/shared/LoadError';
import { withDay } from '@/features/shared/logDay';
import { usePrayerStatuses } from '@/features/shared/prayer-statuses';
import { SectionSkeleton } from '@/features/shared/SectionSkeleton';
import { useDelayed } from '@/features/shared/useDelayed';
import { alsoTodayRows, loggedAnything } from '@/features/today/also-today';
import { parseDay } from '@/features/today/date';
import { LOG_ROUTES, QUICK_TILES, SEE_ROUTES, type LogTarget } from '@/features/today/routes';
import { SalahDay } from '@/features/today/SalahDay';
import { makeStyles } from '@/theme';
import { addDays, longDay, yearOf, type Day } from '../dates';
import { prayersLine, routineLines } from '../dayDetail';
import { useFirstDayRead, useRhythmToday } from '../queries';
import { reachedIn } from '../show';
import { RangeNav } from './parts';

/** What can be added to a day gone by. Dhikr is counted live, and "More" is Today's. */
const TILES = QUICK_TILES.filter((t) => t.id !== 'dhikr' && t.id !== 'more');

export const dayPath = (day: Day) => `/rhythm/day/${day}` as const;

/**
 * One past day in full: its prayers, the routine as it was then, the tasks,
 * everything else that was logged, and the milestones reached. A day within
 * the past year can still be filled in, right here; an older one is read only
 * (the server takes no logs for it). Today has a page of its own.
 */
export function DayScreen({ day }: { day: Day }) {
  const today = useRhythmToday();
  const { firstDay, known } = useFirstDayRead();
  if (day >= today) return <Redirect href="/today" />;
  // An old link to a day before day one: there is nothing there to look at
  if (known && firstDay && day < firstDay) return <Redirect href="/rhythm" />;
  const go = (to: Day) => (to >= today ? router.replace('/today') : router.setParams({ day: to }));
  return (
    <SettingsScreen backLabel="Rhythm" onBack={() => goBackOr('/rhythm')}>
      <View>
        <RangeNav heading={longDay(day, today)} canEarlier={!firstDay || day > firstDay} canLater onEarlier={() => go(addDays(day, -1))} onLater={() => go(addDays(day, 1))} />
        <Text variant="caption" color="inkMuted" align="center">
          {hijriLabel(day)}
        </Text>
      </View>
      {/* Its own state and sheets for each day */}
      <DayBody key={day} day={day} today={today} />
    </SettingsScreen>
  );
}

function DayBody({ day, today }: { day: Day; today: Day }) {
  const styles = useStyles();
  const statuses = usePrayerStatuses();
  const open = canLogOn(day);
  const summary = useQuery({ queryKey: trackingSummaryKeys.day(day), queryFn: () => trackingSummaryApi.day(day) });
  const known = useDayForRoutine(day, summary.data);
  const routine = useRoutineSheets(day, summary.data);
  const own = useOwnSheets(day, summary.data);
  const tasks = useTasksOn(day).data ?? [];
  const plan = usePlan();
  const goalList = useGoals().data;
  const reached = useMemo(() => reachedIn(goalList ?? [], { start: day, through: day }), [goalList, day]);

  const loading = summary.data === undefined && summary.fetchStatus === 'fetching' && !summary.isError;
  const showSkeleton = useDelayed(loading);
  const rows = alsoTodayRows(summary.data);
  // The day's summary names the intentions held but not for how long: the holds themselves do
  const holds = useHoldsOn(day).data ?? [];
  const hasRoutine = routineOn(routine.items, day, known).length > 0;

  if (summary.data === undefined && !open) {
    if (loading) return showSkeleton ? <SectionSkeleton rows={4} /> : null;
    return <LoadError what="this day" error={summary.error} offline={summary.fetchStatus === 'paused'} onRetry={() => void summary.refetch()} />;
  }

  const anything = loggedAnything(summary.data) || tasks.length > 0;
  const prayers = summary.data ? prayersLine(summary.data, (id) => statuses.nameOf[id] === 'MISSED') : null;
  const old = open || !summary.data ? [] : routineLines(routine.items, day, summary.data);

  return (
    <>
      {open ? (
        <SalahDay day={day} heading="Salah" />
      ) : prayers ? (
        <ListGroup title="Salah">
          <ListRow icon="salah" title="The five prayers" subtitle={prayers} />
        </ListGroup>
      ) : null}

      {open && hasRoutine ? <RoutineList day={day} summary={known} sheets={routine} title="Your routine that day" /> : null}
      {old.length ? (
        <ListGroup title="Your routine that day">
          {old.map((r) => (
            <ListRow key={r.id} icon={ICON_OF[routine.items.find((i) => i.id === r.id)!.kind]} title={r.title} subtitle={r.words} />
          ))}
        </ListGroup>
      ) : null}

      <OwnDay own={own} readOnly={!open} />

      {tasks.length ? <TaskList title="Tasks" tasks={tasks} plan={plan} /> : null}

      {rows.length ? (
        <ListGroup title="Also that day">
          {rows.map((r) => (
            <ListRow key={r.id} icon={r.icon} title={r.title} subtitle={r.subtitle} chevron onPress={() => router.push(SEE_ROUTES[r.id])} />
          ))}
        </ListGroup>
      ) : null}

      {holds.length ? (
        <ListGroup title="Intentions you held">
          {holds.map((h) => (
            <ListRow key={h.id} icon="intention" title={h.intention?.name ?? ''} subtitle={holdSpanLabel(h, parseDay(day))} />
          ))}
        </ListGroup>
      ) : null}

      {reached.length ? (
        <ListGroup title="Reached that day">
          {reached.map((r) => (
            <ListRow key={r.key} icon="check" title={r.whole ? r.title : r.what} subtitle={r.whole ? 'Goal reached' : r.title} />
          ))}
        </ListGroup>
      ) : null}

      {!open && !anything && !prayers ? (
        <EmptyState icon="rhythm" title="Nothing logged that day">
          A quiet day is just a quiet day.
        </EmptyState>
      ) : null}

      {open ? (
        <View style={styles.section}>
          <SectionTitle>Add to this day</SectionTitle>
          <QuickLog
            label={`Add to ${longDay(day, today)}`}
            items={TILES}
            onSelect={(id) => router.push(withDay(LOG_ROUTES[id as LogTarget], day))}
          />
        </View>
      ) : (
        <Text variant="caption" color="inkMuted">
          {`Days older than a year can be read, not changed.${yearOf(day) === yearOf(today) ? '' : ` This one is from ${yearOf(day)}.`}`}
        </Text>
      )}
      {routine.sheets}
      {own.sheets}
      {plan.sheets}
    </>
  );
}

const useStyles = makeStyles((t) => ({
  section: { gap: t.space[2] },
}));
