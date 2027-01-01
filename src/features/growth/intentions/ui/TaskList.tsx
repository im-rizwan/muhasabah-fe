import { useMemo, useRef } from 'react';
import { View } from 'react-native';
import type { Task } from '@/api/intentions';
import { CheckRow } from '@/components/ui/CheckRow';
import { ListRow } from '@/components/ui/ListGroup';
import { SectionTitle } from '@/components/ui/SectionTitle';
import { Text } from '@/components/ui/Text';
import { makeStyles } from '@/theme';
import { useServerIds } from '../../shared/useServerIds';
import { orderTasks, statusOf, taskSubtitle } from '../logic';
import { useIntentions, useTaskPriorities, useTaskStatuses } from '../queries';
import type { usePlan } from './usePlan';

export interface TaskListProps {
  title: string;
  tasks: Task[];
  plan: Pick<ReturnType<typeof usePlan>, 'openTask' | 'toggleTask'>;
  /** Leave out the intention's name under each task (the screen is already about one). */
  hideIntention?: boolean;
  /** A last row that adds one. */
  onAdd?: () => void;
  addLabel?: string;
  /** Said first under each task: the day it is from or for. */
  caption?: (task: Task) => string | undefined;
  /** Opens it another way (a task from an earlier day asks what to do with it). */
  onOpen?: (task: Task) => void;
  /** Ticking one from another day counts for today, the day it was done. */
  countsToday?: boolean;
  /** Keeps the order given instead of putting the important ones first. */
  inOrder?: boolean;
}

/**
 * Tasks in the order they stay in: the usual one, and the place each had when
 * it was first shown here for as long as the page is open. One that arrives
 * later goes above the ones already done.
 */
export function useTaskOrder(tasks: Task[], inOrder = false): Task[] {
  const statuses = useTaskStatuses();
  const priorities = useTaskPriorities();
  const resolve = useServerIds();
  // The place each task had when it was first shown here; tasks that arrive later go by the usual order
  const places = useRef(new Map<string, number>());
  return useMemo(() => {
    const sorted = inOrder ? tasks : orderTasks(tasks, statuses.data, priorities.data);
    if (!statuses.data) return sorted;
    const place = (t: Task) => places.current.get(resolve(t.id));
    const known = sorted.filter((t) => place(t) !== undefined).sort((a, b) => place(a)! - place(b)!);
    const fresh = sorted.filter((t) => place(t) === undefined);
    // A new task goes above the ones already done
    const firstDone = known.findIndex((t) => statusOf(t, statuses.data) === 'done');
    const at = firstDone === -1 ? known.length : firstDone;
    const list = known.length ? [...known.slice(0, at), ...fresh, ...known.slice(at)] : fresh;
    places.current = new Map(list.map((t, i) => [resolve(t.id), i]));
    return list;
  }, [tasks, statuses.data, priorities.data, resolve, inOrder]);
}

export interface TaskRowProps extends Pick<TaskListProps, 'plan' | 'hideIntention' | 'caption' | 'onOpen' | 'countsToday'> {
  task: Task;
  divider: boolean;
}

/** One task: the circle ticks it off or puts it back, the words open it. */
export function TaskRow({ task: t, plan, hideIntention = false, caption, onOpen, countsToday = false, divider }: TaskRowProps) {
  const styles = useStyles();
  const intentions = useIntentions();
  const statuses = useTaskStatuses();
  const priorities = useTaskPriorities();
  const status = statusOf(t, statuses.data);
  const done = status === 'done';
  const about = hideIntention ? undefined : taskSubtitle(t, intentions.data, priorities.data);
  const said = [caption?.(t), status === 'doing' ? 'Doing' : null, about].filter(Boolean).join(' · ');
  return (
    <CheckRow
      state={done ? 'done' : 'open'}
      markLabel={`${t.title}: ${done ? 'Done' : status === 'doing' ? 'Doing' : 'To do'}`}
      markHint={done ? 'Puts it back on your list' : 'Marks it done'}
      onMark={() => plan.toggleTask(t, countsToday)}
      onPress={() => (onOpen && !done ? onOpen(t) : plan.openTask(t))}
      pressLabel={[t.title, done ? 'Done' : null, said || null].filter(Boolean).join(', ')}
      divider={divider}
    >
      <View style={styles.words}>
        <Text color={done ? 'inkMuted' : 'ink'}>{t.title}</Text>
        {said ? (
          <Text variant="caption" color="inkMuted">
            {said}
          </Text>
        ) : null}
      </View>
    </CheckRow>
  );
}

/**
 * Tasks you can tick off where you see them: press the circle and it's done,
 * press it again and it's back, press the words for the rest. A task ticked
 * off stays where it is until you come back, so nothing jumps from under your
 * finger; it only grows quieter.
 */
export function TaskList({ title, tasks, onAdd, addLabel = 'Add a task', inOrder = false, ...row }: TaskListProps) {
  const styles = useStyles();
  const resolve = useServerIds();
  const ordered = useTaskOrder(tasks, inOrder);
  return (
    <View style={styles.section}>
      <SectionTitle>{title}</SectionTitle>
      <View style={styles.card} accessibilityRole="list" accessibilityLabel={title}>
        {ordered.map((t, i) => (
          <TaskRow key={resolve(t.id)} task={t} {...row} divider={i > 0} />
        ))}
        {onAdd ? <ListRow icon="plus" title={addLabel} tone="action" onPress={onAdd} divider={ordered.length > 0} /> : null}
      </View>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  section: { gap: t.space[2] },
  card: { backgroundColor: t.colors.surface, borderWidth: 1, borderColor: t.colors.line, borderRadius: t.radius.md, overflow: 'hidden' },
  words: { flex: 1, minWidth: 0 },
}));
