import { useEffect, useMemo, useState } from 'react';
import { View } from 'react-native';
import { SettingsScreen } from '@/components/layout/SettingsScreen';
import { Button } from '@/components/ui/Button';
import { CheckRow } from '@/components/ui/CheckRow';
import { Chip } from '@/components/ui/Chip';
import { Notice } from '@/components/ui/Notice';
import { SectionTitle } from '@/components/ui/SectionTitle';
import { Text } from '@/components/ui/Text';
import { goBackOr } from '@/features/navigation';
import { useList } from '@/features/lists/queries';
import { today } from '@/features/shared/dates';
import { makeStyles } from '@/theme';
import { toast } from '@/components/ui/Toast';
import { useOfflineMutation } from '@/sync';
import { createVars, draftOfFirst, periodGoal } from '../draft';
import { createGoal, createItem } from '../mutations';
import { useRoutine } from '../queries';
import { FIRST_STARTERS, PERIODS, STARTER_GROUPS, type Period } from '../starters';

/** More than this on day one, and a word about starting smaller. */
const PLENTY = 3;

export interface StartRoutineProps {
  /** Called once it's chosen (or skipped). */
  onDone: () => void;
}

/**
 * Choosing a first routine: tick one to three small things, and for how long
 * to try them. Each starts at a small size, to change later. Its content, for
 * Plan's own page and the last step of getting started.
 */
export function useStartRoutine({ onDone }: StartRoutineProps) {
  const styles = useStyles();
  const routine = useRoutine();
  const dhikr = useList('dhikr-types');
  const prayers = useList('other-prayer-types');
  const lists = useMemo(() => [...(dhikr.data ?? []), ...(prayers.data ?? [])], [dhikr.data, prayers.data]);
  const [chosen, setChosen] = useState<string[]>([]);
  const [period, setPeriod] = useState<Period>('month');
  const createItemM = useOfflineMutation(createItem);
  const createGoalM = useOfflineMutation(createGoal);
  // Witr or Istighfar count by themselves once their own list is in: a press before then waits for it
  const settled = [dhikr, prayers].every((q) => q.data !== undefined || q.isError || q.fetchStatus === 'paused');
  const [waiting, setWaiting] = useState(false);
  const has = new Set((routine.data ?? []).filter((i) => !i.archivedAt).map((i) => i.name));

  function start() {
    // Everything unticked again while it waited
    if (!chosen.length) return setWaiting(false);
    if (!settled && FIRST_STARTERS.some((s) => s.refName && chosen.includes(s.id))) return setWaiting(true);
    setWaiting(false);
    const items = routine.data ?? [];
    const now = new Date().toISOString();
    const day = today();
    FIRST_STARTERS.filter((s) => chosen.includes(s.id)).forEach((s, i) => {
      const draft = draftOfFirst(s, lists, period);
      const vars = createVars(draft, items, day, now);
      const { clientId } = createItemM.mutate({ ...vars, sortOrder: vars.sortOrder + i }, { toast: null });
      const goal = periodGoal(draft, clientId, day, now);
      if (goal) createGoalM.mutate(goal, { toast: null });
    });
    toast.show({ message: 'Your routine is on Today. Bismillah', icon: 'check' });
    onDone();
  }
  useEffect(() => {
    if (waiting && settled) start();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [waiting, settled]);

  const n = chosen.length;
  return {
    count: n,
    waiting,
    start,
    startLabel: n === 0 ? 'Choose at least one' : n === 1 ? 'Start with this one' : `Start with these ${n}`,
    content: (
      <>
        {STARTER_GROUPS.map((g) => (
          <View key={g.title} style={styles.section}>
            <SectionTitle>{g.title}</SectionTitle>
            <View style={styles.card} accessibilityRole="list" accessibilityLabel={g.title}>
              {g.starters
                .filter((s) => !s.own && !has.has(s.title))
                .map((s, i) => {
                  const on = chosen.includes(s.id);
                  const press = () => setChosen(on ? chosen.filter((x) => x !== s.id) : [...chosen, s.id]);
                  return (
                    <CheckRow key={s.id} state={on ? 'done' : 'open'} markLabel={`${s.title}, ${s.hint}`} onMark={press} divider={i > 0}>
                      <View style={styles.words}>
                        <Text>{s.title}</Text>
                        <Text variant="caption" color="inkMuted">
                          {s.hint}
                        </Text>
                      </View>
                    </CheckRow>
                  );
                })}
            </View>
          </View>
        ))}
        {n > PLENTY ? (
          <Notice icon="intention" title={`${n} is a lot to begin with`}>
            You can. Many people find three easier to hold on to, and add the rest once those feel natural.
          </Notice>
        ) : null}
        <View style={styles.section}>
          <SectionTitle>Try it for</SectionTitle>
          <View style={styles.chips} accessibilityRole="radiogroup" accessibilityLabel="Try it for">
            {PERIODS.map((p) => (
              <Chip key={p.value} selected={period === p.value} onChange={() => setPeriod(p.value)}>
                {p.label}
              </Chip>
            ))}
          </View>
          <Text variant="caption" color="inkMuted">
            {period === 'none' ? 'It stays as it is until you change it.' : 'At the end you see how it went, and choose what comes next.'}
          </Text>
        </View>
      </>
    ),
  };
}

/** /plan/start */
export function StartScreen() {
  const back = () => goBackOr('/plan?section=routine');
  const routine = useStartRoutine({ onDone: () => goBackOr('/today') });
  return (
    <SettingsScreen
      backLabel="Plan"
      onBack={back}
      title="Start small"
      body="Pick one to three things you could keep even on a hard day. You can change their size, or add more, whenever you like."
      footer={
        <Button variant="primary" size="lg" block disabled={routine.count === 0} loading={routine.waiting} onPress={routine.start}>
          {routine.startLabel}
        </Button>
      }
    >
      {routine.content}
    </SettingsScreen>
  );
}

const useStyles = makeStyles((t) => ({
  section: { gap: t.space[2] },
  card: { backgroundColor: t.colors.surface, borderWidth: 1, borderColor: t.colors.line, borderRadius: t.radius.md, overflow: 'hidden' },
  words: { flex: 1, minWidth: 0 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: t.space[2] },
}));
