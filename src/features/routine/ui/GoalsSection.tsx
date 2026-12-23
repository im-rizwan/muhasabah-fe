import { useEffect } from 'react';
import { View } from 'react-native';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { ListRow } from '@/components/ui/ListGroup';
import { SectionTitle } from '@/components/ui/SectionTitle';
import type { Goal } from '@/api/routine';
import type { GrowthSectionProps } from '@/features/growth/sections';
import { today } from '@/features/shared/dates';
import { LoadError } from '@/features/shared/LoadError';
import { SectionSkeleton } from '@/features/shared/SectionSkeleton';
import { retryLoad, sectionLoad } from '@/features/shared/sectionLoad';
import { useDelayed } from '@/features/shared/useDelayed';
import { useDaySummary } from '@/features/today/queries';
import { makeStyles } from '@/theme';
import { goalState } from '../logic';
import { GoalRow } from './GoalCard';
import { useGoalSheets } from './useGoalSheets';
import { useRoutineSheets } from './useRoutineSheets';

/** Plan › Goals: what they're aiming for, how far it has come, and everything they've reached. */
export function GoalsSection({ startLogging, onStarted }: GrowthSectionProps) {
  const day = today();
  const styles = useStyles();
  const summary = useDaySummary(day);
  const routine = useRoutineSheets(day, summary.data);
  const goals = useGoalSheets({ onAddToRoutine: () => routine.add() });
  const { pending, error } = sectionLoad([goals.query]);
  const showSkeleton = useDelayed(pending);

  useEffect(() => {
    if (!startLogging || pending) return;
    if (startLogging === 'add') goals.add();
    onStarted?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [startLogging, pending]);

  if (error) return <LoadError what="your goals" error={error} onRetry={() => retryLoad([goals.query])} />;
  if (pending) return showSkeleton ? <SectionSkeleton rows={4} /> : null;

  const open = goals.goals.filter((g) => goalState(g, day) === 'open');
  const reached = goals.goals.filter((g) => goalState(g, day) === 'reached').sort((a, b) => (a.reachedOn! < b.reachedOn! ? 1 : -1));
  const past = goals.goals.filter((g) => ['over', 'letGo'].includes(goalState(g, day)));

  const group = (title: string, list: Goal[], add = false) =>
    list.length || add ? (
      <View style={styles.section}>
        <SectionTitle note={title === 'Reached' ? String(list.length) : undefined}>{title}</SectionTitle>
        <View style={styles.card}>
          {list.map((g, i) => (
            <GoalRow key={g.id} goal={g} today={day} onPress={() => goals.open(g)} divider={i > 0} />
          ))}
          {add ? <ListRow icon="plus" title="Set a goal" tone="action" onPress={goals.add} divider={list.length > 0} /> : null}
        </View>
      </View>
    ) : null;

  return (
    <>
      {goals.goals.length === 0 ? (
        <>
          <EmptyState icon="intention" title="Something to aim for">
            Keep a habit for a month, finish a hundred pages, or set milestones of your own. Begin with one you can see yourself reaching.
          </EmptyState>
          <Button variant="primary" size="lg" icon="plus" block onPress={goals.add}>
            Set a goal
          </Button>
        </>
      ) : (
        <>
          {group('On your way', open, true)}
          {group('Reached', reached)}
          {group('Earlier', past)}
        </>
      )}
      {routine.sheets}
      {goals.sheets}
    </>
  );
}

const useStyles = makeStyles((t) => ({
  section: { gap: t.space[2] },
  card: { backgroundColor: t.colors.surface, borderWidth: 1, borderColor: t.colors.line, borderRadius: t.radius.md, overflow: 'hidden' },
}));
