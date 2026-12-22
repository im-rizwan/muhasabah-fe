import { useEffect, useMemo } from 'react';
import { router } from 'expo-router';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { ListGroup, ListRow } from '@/components/ui/ListGroup';
import { shiftDay, today } from '@/features/shared/dates';
import { LoadError } from '@/features/shared/LoadError';
import { SectionSkeleton } from '@/features/shared/SectionSkeleton';
import { retryLoad, sectionLoad } from '@/features/shared/sectionLoad';
import { useDelayed } from '@/features/shared/useDelayed';
import type { GrowthSectionProps } from '../../sections';
import { dayCaption, groupTasks, stillToDo } from '../logic';
import { useTasksAhead, useTasksEarlier, useTasksOn, useTaskStatuses } from '../queries';
import { TaskList } from './TaskList';
import { tasksHref, usePlan } from './usePlan';

/** How many days ahead each get their own list; the rest are together under Later. */
const NEAR_DAYS = 6;

/**
 * Growth › Tasks: everyday things to do, for an intention or not. What is
 * still to do from before, today, then the days to come. The same tasks show
 * on Today; `&log=task` opens the sheet that adds one.
 */
export function TasksSection({ startLogging, onStarted }: GrowthSectionProps) {
  const day = today();
  const todays = useTasksOn(day);
  const ahead = useTasksAhead();
  const earlier = useTasksEarlier();
  const statuses = useTaskStatuses();
  const plan = usePlan();
  const { pending, error } = sectionLoad([todays, ahead]);
  const showSkeleton = useDelayed(pending);

  useEffect(() => {
    if (!startLogging || pending) return;
    if (startLogging === 'task') plan.addTask();
    onStarted?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [startLogging, pending]);

  const before = useMemo(() => stillToDo(earlier.data, statuses.data), [earlier.data, statuses.data]);
  const near = shiftDay(day, NEAR_DAYS);
  const groups = useMemo(() => groupTasks((ahead.data ?? []).filter((t) => t.date.slice(0, 10) <= near), 'soonest'), [ahead.data, near]);
  const later = useMemo(
    () => (ahead.data ?? []).filter((t) => t.date.slice(0, 10) > near).sort((a, b) => a.date.localeCompare(b.date)),
    [ahead.data, near]
  );

  if (error) {
    // A task can still be added; it is sent once the connection is back
    return (
      <>
        <LoadError what="your tasks" error={error} onRetry={() => retryLoad([todays, ahead])} />
        <Button variant="secondary" size="lg" icon="plus" block onPress={() => plan.addTask()}>
          Add a task
        </Button>
        {plan.sheets}
      </>
    );
  }
  if (pending) return showSkeleton ? <SectionSkeleton rows={5} /> : null;

  const nothing = !todays.data?.length && !ahead.data?.length && !before.length;
  return (
    <>
      {nothing ? (
        <>
          <EmptyState icon="tasks" title="Nothing to do yet">
            Groceries, a call you owe, a form to post. Add it for today or the days ahead, and it waits for you on Today.
          </EmptyState>
          <Button variant="primary" size="lg" icon="plus" block onPress={() => plan.addTask()}>
            Add a task
          </Button>
        </>
      ) : (
        <>
          {before.length ? (
            <TaskList title="Still to do from before" tasks={before} plan={plan} caption={(t) => dayCaption(t.date.slice(0, 10))} onOpen={plan.openCarried} countsToday inOrder />
          ) : null}
          <TaskList title="Today" tasks={todays.data ?? []} plan={plan} onAdd={() => plan.addTask()} />
          {groups.map((g) => (
            <TaskList key={g.day} title={g.title} tasks={g.tasks} plan={plan} countsToday />
          ))}
          {later.length ? <TaskList title="Later" tasks={later} plan={plan} caption={(t) => dayCaption(t.date.slice(0, 10))} countsToday inOrder /> : null}
        </>
      )}
      <ListGroup>
        <ListRow icon="tasks" title="Every task, by day" onPress={() => router.push(tasksHref())} />
      </ListGroup>
      {plan.sheets}
    </>
  );
}
