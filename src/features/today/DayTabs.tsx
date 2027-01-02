import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import type { IntentionHold, Task } from '@/api/intentions';
import { FoldRow } from '@/components/ui/FoldRow';
import type { IconName } from '@/components/ui/Icon';
import { ListRow } from '@/components/ui/ListGroup';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { Text } from '@/components/ui/Text';
import { useServerIds } from '@/features/growth/shared/useServerIds';
import { dayCaption, holdSpanLabel, statusOf } from '@/features/growth/intentions/logic';
import { useTaskStatuses } from '@/features/growth/intentions/queries';
import { TaskRow, useTaskOrder } from '@/features/growth/intentions/ui/TaskList';
import type { usePlan } from '@/features/growth/intentions/ui/usePlan';
import { AheadLine } from '@/features/ahead/ui/AheadCard';
import { goalsForToday, goalState } from '@/features/routine/logic';
import { GOALS_HREF } from '@/features/routine/routes';
import { GoalRow } from '@/features/routine/ui/GoalCard';
import { StartSmallCard } from '@/features/routine/ui/StartSmallCard';
import type { GoalSheets } from '@/features/routine/ui/useGoalSheets';
import type { Day } from '@/features/shared/dates';
import { makeStyles } from '@/theme';
import { dayOf } from './date';
import { FoldedRows } from './FoldedRows';
import { OtherRoutines } from './OtherRoutines';
import type { PartOfToday } from './parts';

export type DayTab = 'routine' | 'tasks' | 'goals';

/** Where the tabs open: on the tasks while one is to be done, else on the routine. */
export const opensOn = (tasksLeft: number): DayTab => (tasksLeft > 0 ? 'tasks' : 'routine');

const SHOWN = 5;
/** Rows of the routine tab, the other routines' too, before those are one line each. */
const ROOM = 8;

export interface DayTabsProps {
  tab: DayTab;
  onTab: (tab: DayTab) => void;
  day: Day;
  now: Date;
  /** How much is left is said on the tabs: not to someone who has just come back, nor on an evening that went another way. */
  counts: boolean;
  /** What there is to do is known. */
  ready: boolean;
  routine: {
    part: PartOfToday;
    /** False before there is a routine at all. */
    begun: boolean;
    /** What is different about today: excused days. */
    about: { icon: IconName; title: string; subtitle: string; onPress: () => void } | null;
    /** Null on a day gone by. */
    onAdd: (() => void) | null;
  };
  /** Left from the last few days first, then today's. */
  tasks: { all: Task[]; left: number; soon: Task[]; ready: boolean };
  /** Null on a day gone by: they are only ever about now, and so is adding to a day. */
  goals: GoalSheets | null;
  holds: IntentionHold[];
  plan: ReturnType<typeof usePlan>;
}

/** What there is to do beside worship, in one place: the routine, the tasks, and what it all is for. One of the three at a time. */
export function DayTabs({ tab, onTab, day, now, counts, ready, routine, tasks, goals, holds, plan }: DayTabsProps) {
  const styles = useStyles();
  const onAdd = routine.onAdd;
  const named = (name: string, left: number) => (counts && left ? `${name} ${left}` : name);
  return (
    <View style={styles.section} testID="day-tabs">
      <SegmentedControl
        block
        label="What to look at"
        value={tab}
        onChange={onTab}
        options={[
          { value: 'routine', label: named('Routine', routine.part.left) },
          { value: 'tasks', label: named('Tasks', tasks.left) },
          ...(goals ? [{ value: 'goals' as const, label: 'Goals' }] : []),
        ]}
      />
      {tab === 'routine' ? (
        <>
          {routine.begun || !routine.part.empty ? (
            <View style={styles.card}>
              {routine.about ? <ListRow icon={routine.about.icon} title={routine.about.title} subtitle={routine.about.subtitle} chevron onPress={routine.about.onPress} /> : null}
              <FoldedRows
                items={routine.part.items}
                show={SHOWN}
                ready={ready}
                day={day}
                label="Your routine"
                under={!!routine.about}
                doneToo={!goals}
                after={(divider) => (
                  <>
                    <OtherRoutines groups={routine.part.others} room={ROOM - Math.min(SHOWN, routine.part.items.length)} ready={ready} day={day} under={divider} all={!goals} />
                    {onAdd ? <ListRow icon="plus" title="Add to your routine" tone="action" onPress={onAdd} divider={divider || routine.part.others.length > 0} /> : null}
                  </>
                )}
              />
              {onAdd || !routine.part.empty ? null : <None>Nothing in your routine that day</None>}
            </View>
          ) : (
            <StartSmallCard />
          )}
          {goals ? <AheadLine /> : null}
        </>
      ) : tab === 'tasks' ? (
        <TasksTab day={day} now={now} tasks={tasks} plan={plan} past={!goals} />
      ) : goals ? (
        <GoalsTab day={day} goals={goals} holds={holds} plan={plan} />
      ) : null}
    </View>
  );
}

function TasksTab({ day, now, tasks: { all, soon, ready }, plan, past }: Pick<DayTabsProps, 'day' | 'now' | 'tasks' | 'plan'> & { past: boolean }) {
  const styles = useStyles();
  const resolve = useServerIds();
  const statuses = useTaskStatuses().data;
  const ordered = useTaskOrder(all);
  const [ahead, setAhead] = useState(false);
  // The page says which day it is
  const caption = (t: Task) => (past ? undefined : dayCaption(dayOf(t.date), now));
  const next = soon[0];
  return (
    <View style={styles.card}>
      <FoldedRows
        items={ordered.map((t) => ({
          id: resolve(t.id),
          done: statusOf(t, statuses) === 'done',
          draw: (divider) => <TaskRow task={t} plan={plan} caption={caption} onOpen={(x) => (dayOf(x.date) < day ? plan.openCarried(x) : plan.openTask(x))} countsToday={!past} divider={divider} />,
        }))}
        doneToo={past}
        show={SHOWN}
        ready={ready}
        day={day}
        label="Tasks"
        after={past ? undefined : (divider) => (
          <>
            {next ? (
              <FoldRow title="Coming up" subtitle={ahead ? undefined : [next.title, caption(next)].filter(Boolean).join(' · ')} value={String(soon.length)} open={ahead} onPress={() => setAhead(!ahead)} divider={divider} />
            ) : null}
            {ahead && next ? (
              <View accessibilityRole="list" accessibilityLabel="Coming up">
                {soon.map((t) => (
                  <TaskRow key={resolve(t.id)} task={t} plan={plan} caption={caption} countsToday divider />
                ))}
              </View>
            ) : null}
            <ListRow icon="plus" title="Add a task" tone="action" onPress={() => plan.addTask()} divider={divider || !!next} />
          </>
        )}
      />
      {past && !all.length ? <None>No tasks that day</None> : null}
    </View>
  );
}

/** A tab with nothing in it, on a day gone by. */
function None({ children }: { children: string }) {
  const styles = useStyles();
  return (
    <Text color="inkMuted" style={styles.none}>
      {children}
    </Text>
  );
}

function GoalsTab({ day, goals, holds, plan }: Pick<DayTabsProps, 'day' | 'holds' | 'plan'> & { goals: GoalSheets }) {
  const styles = useStyles();
  const shown = goalsForToday(goals.goals, day);
  const more = goals.goals.filter((g) => goalState(g, day) === 'open' && !shown.includes(g)).length;
  return (
    <View style={styles.card}>
      {shown.map((g, i) => (
        <GoalRow key={g.id} goal={g} today={day} onPress={() => goals.open(g)} divider={i > 0} />
      ))}
      {more ? <ListRow title="All your goals" value={`${more} more`} onPress={() => router.push(GOALS_HREF)} divider={shown.length > 0} /> : null}
      {shown.length || more ? null : <ListRow icon="plus" title="Set a goal" tone="action" onPress={() => goals.add()} />}
      {holds.map((h) => (
        <ListRow key={h.id} icon="intention" title={h.intention?.name ?? ''} subtitle={holdSpanLabel(h)} onPress={() => plan.openHold(h)} divider />
      ))}
      <ListRow icon="plus" title="Hold an intention" tone="action" onPress={() => plan.startHold()} divider />
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  section: { gap: t.space[2] },
  none: { paddingVertical: t.space[4], paddingHorizontal: t.space[4] },
  card: { backgroundColor: t.colors.surface, borderWidth: 1, borderColor: t.colors.line, borderRadius: t.radius.md, overflow: 'hidden' },
}));
