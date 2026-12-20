import { useMemo, useState } from 'react';
import { View } from 'react-native';
import { SettingsScreen } from '@/components/layout/SettingsScreen';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { ListGroup, ListRow } from '@/components/ui/ListGroup';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { goBackOr } from '@/features/navigation';
import { makeStyles } from '@/theme';
import { shiftDay, today } from '@/features/shared/dates';
import { LoadError } from '@/features/shared/LoadError';
import { SectionSkeleton } from '@/features/shared/SectionSkeleton';
import { retryLoad, sectionLoad } from '@/features/shared/sectionLoad';
import { ShowEarlier, useShownGroups } from '../../shared/ShowEarlier';
import { useDelayed } from '@/features/shared/useDelayed';
import { useServerIds } from '../../shared/useServerIds';
import { groupTasks, orderTasks, statusLabel, statusOf, taskSubtitle } from '../logic';
import { useIntentions, useTaskPriorities, useTaskStatuses, useTasksAhead, useTasksEarlier, useTasksOn } from '../queries';
import { GROWTH_INTENTIONS } from './AllIntentionsScreen';
import { usePlan } from './usePlan';

type Which = 'ahead' | 'past';

const WHICH: { value: Which; label: string }[] = [
  { value: 'ahead', label: 'Coming up' },
  { value: 'past', label: 'Earlier' },
];

export interface TasksScreenProps {
  /** Only the tasks linked to this intention (an intention's Show its tasks). */
  intentionId?: string;
}

/**
 * IN-Tasks-days (/growth/tasks): tasks by day, Coming up (tomorrow to a year
 * ahead, soonest first) or Earlier (the past year, newest first). Today's
 * are on the Intentions section. PROPOSED: `?intention=<id>` keeps only one
 * intention's tasks, with today's under Coming up, for its Show its tasks.
 */
export function TasksScreen({ intentionId }: TasksScreenProps) {
  const styles = useStyles();
  const resolve = useServerIds();
  const [which, setWhich] = useState<Which>('ahead');
  const filter = intentionId ? resolve(intentionId) : undefined;
  const ahead = useTasksAhead(which === 'ahead');
  const earlier = useTasksEarlier(which === 'past');
  // Today's are on the Intentions section; read here only for one intention's tasks (under Coming up)
  const todays = useTasksOn(today(), !!filter && which === 'ahead');
  const intentions = useIntentions();
  const statuses = useTaskStatuses();
  const priorities = useTaskPriorities();
  const plan = usePlan();
  const back = () => goBackOr(GROWTH_INTENTIONS);

  const list = which === 'ahead' ? ahead : earlier;
  const loads = filter && which === 'ahead' ? [list, todays] : [list];
  const { pending, error: loadError } = sectionLoad(loads);
  const showSkeleton = useDelayed(pending);

  const intention = filter ? intentions.data?.find((i) => resolve(i.id) === filter) : undefined;

  const groups = useMemo(() => {
    let tasks = list.data ?? [];
    if (filter) {
      if (which === 'ahead') tasks = [...(todays.data ?? []), ...tasks];
      tasks = tasks.filter((t) => t.intentionId && resolve(t.intentionId) === filter);
    }
    return groupTasks(tasks, which === 'ahead' ? 'soonest' : 'newest').map((g) => ({ ...g, tasks: orderTasks(g.tasks, statuses.data, priorities.data) }));
  }, [list.data, todays.data, filter, which, resolve, statuses.data, priorities.data]);
  const { shown, more, showMore } = useShownGroups(groups);

  const addTask = () => plan.addTask({ day: which === 'ahead' && !filter ? shiftDay(today(), 1) : today(), intentionId: filter ?? null });

  let content;
  if (loadError) {
    content = <LoadError what="your tasks" error={loadError} onRetry={() => retryLoad(loads)} />;
  } else if (pending) {
    content = showSkeleton ? <SectionSkeleton rows={4} /> : null;
  } else if (groups.length === 0) {
    content =
      which === 'ahead' ? (
        <EmptyState icon="tasks" title="Nothing planned ahead">
          {filter ? 'No tasks for this intention from today on.' : 'Tasks you add for the days to come show here, soonest first.'}
        </EmptyState>
      ) : (
        <EmptyState icon="tasks" title="No earlier tasks">
          {filter ? 'No tasks for this intention in the past year.' : 'Tasks from the past year show here, newest first.'}
        </EmptyState>
      );
  } else {
    content = (
      <>
        {shown.map((g) => (
          <View key={g.day} style={styles.block}>
            <ListGroup title={g.title}>
              {g.tasks.map((t) => {
                const s = statusOf(t, statuses.data);
                return (
                  <ListRow
                    key={t.id}
                    icon={s === 'done' ? 'check' : 'clock'}
                    title={t.title}
                    subtitle={filter ? undefined : taskSubtitle(t, intentions.data, priorities.data)}
                    value={statusLabel(s)}
                    chevron
                    onPress={() => plan.openTask(t)}
                  />
                );
              })}
            </ListGroup>
          </View>
        ))}
        {more && which === 'past' ? <ShowEarlier onPress={showMore} /> : null}
        {more && which === 'ahead' ? (
          <Button variant="secondary" size="lg" block onPress={showMore}>
            Show later days
          </Button>
        ) : null}
      </>
    );
  }

  return (
    <SettingsScreen backLabel="Intentions" onBack={back} title="Tasks" body={intention ? `For “${intention.name}”` : undefined}>
      <SegmentedControl block label="Which tasks" options={WHICH} value={which} onChange={setWhich} />
      {content}
      <View style={styles.center}>
        <Button variant="quiet" size="md" icon="plus" onPress={addTask}>
          Add a task
        </Button>
      </View>
      {plan.sheets}
    </SettingsScreen>
  );
}

const useStyles = makeStyles(() => ({
  block: { alignSelf: 'stretch' },
  center: { alignItems: 'center' },
}));
