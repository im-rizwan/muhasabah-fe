import { useMemo, useState } from 'react';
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
import { createVars, draftOfStarter, periodGoal } from '../draft';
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
 * Growth's own page and the last step of getting started.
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
  const has = new Set((routine.data ?? []).filter((i) => !i.archivedAt).map((i) => i.name));

  function start() {
    const items = routine.data ?? [];
    const now = new Date().toISOString();
    const day = today();
    FIRST_STARTERS.filter((s) => chosen.includes(s.id)).forEach((s, i) => {
      const draft = draftOfStarter(s, lists, period);
      const vars = createVars(draft, items, day, now);
      const { clientId } = createItemM.mutate({ ...vars, sortOrder: vars.sortOrder + i }, { toast: null });
      const goal = periodGoal(draft, clientId, day, now);
      if (goal) createGoalM.mutate(goal, { toast: null });
    });
    toast.show({ message: 'Your routine is on Today. Bismillah', icon: 'check' });
    onDone();
  }

  const n = chosen.length;
  return {
    count: n,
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
            {period === 'none' ? 'It stays as it is until you change it.' : 'At the end you see how it went, then keep it, grow it or make it lighter.'}
          </Text>
        </View>
      </>
    ),
  };
}

/** /growth/start */
export function StartScreen() {
  const back = () => goBackOr('/growth?section=routine');
  const routine = useStartRoutine({ onDone: () => goBackOr('/today') });
  return (
    <SettingsScreen
      backLabel="Growth"
      onBack={back}
      title="Start small"
      body="Pick one to three things you could keep even on a hard day. You can change their size, or add more, whenever you like."
      footer={
        <Button variant="primary" size="lg" block disabled={routine.count === 0} onPress={routine.start}>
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
