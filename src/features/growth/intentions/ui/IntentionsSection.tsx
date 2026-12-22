import { useEffect, useMemo } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { ListGroup, ListRow } from '@/components/ui/ListGroup';
import { makeStyles } from '@/theme';
import type { GrowthSectionProps } from '../../sections';
import { today } from '@/features/shared/dates';
import { LoadError } from '@/features/shared/LoadError';
import { SectionSkeleton } from '@/features/shared/SectionSkeleton';
import { retryLoad, sectionLoad } from '@/features/shared/sectionLoad';
import { useDelayed } from '@/features/shared/useDelayed';
import { holdSpanLabel, tasksCount } from '../logic';
import { useHoldsOn, useIntentions, useTasksOn } from '../queries';
import { TaskList } from './TaskList';
import { ALL_INTENTIONS_HREF, tasksHref, usePlan } from './usePlan';

/** The `log` values this section takes: `/growth?section=intentions&log=hold` (Today's Holding chips) or `log=task`. */
export type IntentionsStart = 'hold' | 'task';

/**
 * Growth › Intentions (IN-Intentions, IN-Empty, IN-Loading, IN-Offline):
 * today's tasks to tick off, what they're holding now, and the way to other
 * days and every intention. Writes work offline through the outbox.
 */
export function IntentionsSection({ startLogging, onStarted }: GrowthSectionProps) {
  const day = today();
  const intentions = useIntentions();
  const holding = useHoldsOn(day);
  const tasks = useTasksOn(day);
  const plan = usePlan();
  const styles = useStyles();

  const loads = [intentions, holding, tasks];
  const { pending, error: loadError } = sectionLoad(loads);
  const showSkeleton = useDelayed(pending);

  const active = useMemo(() => (intentions.data ?? []).filter((i) => !i.archivedAt), [intentions.data]);
  const todays = tasks.data ?? [];
  const held = holding.data ?? [];

  useEffect(() => {
    if (!startLogging || pending) return;
    if (startLogging === 'hold') plan.startHold();
    else if (startLogging === 'task') plan.addTask();
    else return;
    onStarted?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [startLogging, pending]);

  const holdButton = (
    <Button variant="secondary" size="lg" icon="intention" block onPress={() => plan.startHold()}>
      Hold an intention
    </Button>
  );
  const addTaskButton = (
    <View style={styles.center}>
      <Button variant="quiet" size="md" icon="plus" onPress={() => plan.addTask()}>
        Add a task
      </Button>
    </View>
  );

  if (loadError) {
    // Offline on a cold start (or a failed load): a task can still be added and an intention held;
    // they sync when the connection is back
    return (
      <>
        <LoadError what="your intentions" error={loadError} onRetry={() => retryLoad(loads)} />
        {active.length ? holdButton : null}
        {addTaskButton}
        {plan.sheets}
      </>
    );
  }
  if (pending) return showSkeleton ? <SectionSkeleton button rows={5} /> : null;

  if (active.length === 0 && todays.length === 0 && held.length === 0) {
    return (
      <>
        <EmptyState icon="intention" title="Start with an intention">
          Actions are judged by their intentions. Write one in your own words, hold it for a while, and link the tasks it leads to.
        </EmptyState>
        <Button variant="primary" size="lg" icon="plus" block onPress={plan.newIntention}>
          Write an intention
        </Button>
        <View style={styles.center}>
          <Button variant="quiet" size="md" icon="plus" onPress={() => plan.addTask()}>
            Add a task without one
          </Button>
        </View>
        {plan.sheets}
      </>
    );
  }

  return (
    <>
      <TaskList title="Tasks today" tasks={todays} plan={plan} onAdd={() => plan.addTask()} />
      <ListGroup title="Holding now">
        {[
          ...held.map((h) => {
            const use = plan.uses.get(h.intentionId);
            const name = active.find((i) => i.id === h.intentionId)?.name ?? intentions.data?.find((i) => i.id === h.intentionId)?.name ?? h.intention?.name ?? '';
            const span = holdSpanLabel(h);
            return (
              <ListRow
                key={h.id}
                icon="intention"
                title={name}
                // The task count waits for every hold (it is usageCount less the holds), as on All your intentions
                subtitle={plan.usesKnown && use?.tasks ? `${span} · ${tasksCount(use.tasks)}` : span}
                onPress={() => plan.openHold(h)}
              />
            );
          }),
          <ListRow key="add" icon="plus" title="Hold an intention" tone="action" onPress={() => plan.startHold()} />,
        ]}
      </ListGroup>
      <ListGroup>
        <ListRow icon="tasks" title="Tasks on other days" onPress={() => router.push(tasksHref())} />
        <ListRow icon="intention" title="All your intentions" value={String(active.length)} onPress={() => router.push(ALL_INTENTIONS_HREF)} />
      </ListGroup>
      {plan.sheets}
    </>
  );
}

const useStyles = makeStyles(() => ({
  center: { alignItems: 'center' },
}));
