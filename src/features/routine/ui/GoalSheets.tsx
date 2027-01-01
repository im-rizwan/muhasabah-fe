import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { Button } from '@/components/ui/Button';
import { CheckRow } from '@/components/ui/CheckRow';
import { GlideRow } from '@/components/glide/GlideRow';
import { Chip } from '@/components/ui/Chip';
import { IconButton } from '@/components/ui/IconButton';
import { ListGroup, ListRow } from '@/components/ui/ListGroup';
import { Notice } from '@/components/ui/Notice';
import { SectionTitle } from '@/components/ui/SectionTitle';
import { Sheet } from '@/components/ui/Sheet';
import { Stepper } from '@/components/ui/Stepper';
import { Text } from '@/components/ui/Text';
import { TextField } from '@/components/ui/TextField';
import type { Goal, GoalKind, RoutineItem } from '@/api/routine';
import { CountRow, SheetLead } from '@/features/shared/FormParts';
import { minDay } from '@/features/rhythm/dates';
import { longDay, shiftDay, type Day } from '@/features/shared/dates';
import { makeStyles } from '@/theme';
import { uuid } from '@/utils/uuid';
import { latestSpan } from '../credit';
import { daysToKeep, fitsWith, GOAL_STEPS_MAX, GOAL_TITLE_MAX, goalProblem, latestEnd, namesOf, UNTIL, type GoalDraft } from '../goalDraft';
import { amountWords, goalDone, goalState, markWords, measureOf, unitNoun } from '../logic';
import { shortDay } from '../words';
import { GoalBar } from './GoalBar';
import { goalLines } from './GoalCard';

// ── Which kind ────────────────────────────────────────────────────────────────

const KINDS: { kind: GoalKind; icon: 'check' | 'rhythm' | 'intention'; title: string; subtitle: string }[] = [
  { kind: 'KEEP', icon: 'check', title: 'Keep something up', subtitle: 'Morning adhkar on 25 days of the month' },
  { kind: 'REACH', icon: 'rhythm', title: 'Reach a total', subtitle: '100 pages of Quran, or 600 minutes of learning' },
  { kind: 'STEPS', icon: 'intention', title: 'Milestones of my own', subtitle: 'Learn a surah, part by part' },
];

export function GoalKindSheet({ visible, onChoose, onClose, onClosed }: { visible: boolean; onChoose: (kind: GoalKind) => void; onClose: () => void; onClosed?: () => void }) {
  return (
    <Sheet visible={visible} title="Set a goal" onClose={onClose} onClosed={onClosed}>
      <SheetLead>What would you like to reach?</SheetLead>
      <ListGroup>
        {KINDS.map((k) => (
          <ListRow key={k.kind} icon={k.icon} title={k.title} subtitle={k.subtitle} onPress={() => onChoose(k.kind)} />
        ))}
      </ListGroup>
    </Sheet>
  );
}

// ── Setting or changing one ───────────────────────────────────────────────────

export interface GoalSheetProps {
  visible: boolean;
  draft: GoalDraft;
  onDraft: (d: GoalDraft) => void;
  /** What was chosen for it to be about. */
  items: readonly RoutineItem[];
  /** What there is to choose from. */
  choices: readonly RoutineItem[];
  /** Nothing in the routine this kind of goal could be about. */
  nothingToChoose: boolean;
  onAddToRoutine: () => void;
  onPickDay: () => void;
  onSave: () => void;
  onClose: () => void;
  onClosed?: () => void;
}

const HEADING: Record<GoalKind, string> = { KEEP: 'Keep something up', REACH: 'Reach a total', STEPS: 'Milestones of my own' };
const TOTALS = [30, 50, 100, 300, 604];

export function GoalSheet({ visible, draft, onDraft, items, choices, nothingToChoose, onAddToRoutine, onPickDay, onSave, onClose, onClosed }: GoalSheetProps) {
  const styles = useStyles();
  const [tried, setTried] = useState(false);
  useEffect(() => {
    if (visible) setTried(false);
  }, [visible]);
  const editing = draft.id !== null;
  const problem = tried ? goalProblem(draft) : null;
  const set = (part: Partial<GoalDraft>) => onDraft({ ...draft, ...part });
  const unit = items[0] ? latestSpan(items[0]) : null;
  const most = daysToKeep(items, draft);

  if (nothingToChoose && draft.kind !== 'STEPS') {
    return (
      <Sheet
        visible={visible}
        title={HEADING[draft.kind]}
        onClose={onClose}
        onClosed={onClosed}
        actions={
          <Button variant="primary" size="lg" block onPress={onAddToRoutine}>
            Add to your routine
          </Button>
        }
      >
        <SheetLead>
          {draft.kind === 'KEEP'
            ? 'This goal follows something in your routine. Add one small thing first, then come back to it.'
            : 'A total follows something you count, such as pages, verses or minutes. Add it to your routine first.'}
        </SheetLead>
      </Sheet>
    );
  }

  const moveStep = (i: number, title: string) => set({ steps: draft.steps.map((s, j) => (j === i ? { ...s, title } : s)) });
  const addStep = () => set({ steps: [...draft.steps, { id: uuid(), title: '', doneOn: null }] });

  return (
    <Sheet
      visible={visible}
      size="large"
      title={editing ? 'Change this goal' : HEADING[draft.kind]}
      onClose={onClose}
      onClosed={onClosed}
      actions={
        <Button variant="primary" size="lg" block onPress={() => (goalProblem(draft) ? setTried(true) : onSave())}>
          {editing ? 'Save changes' : 'Set this goal'}
        </Button>
      }
    >
      {draft.kind === 'STEPS' ? null : (
        <View style={styles.group}>
          <SectionTitle>What it’s about</SectionTitle>
          {editing ? (
            <Text>{namesOf(items)}</Text>
          ) : (
            <View style={styles.chips} accessibilityLabel="What it’s about">
              {choices.map((i) => {
                const on = draft.itemIds.includes(i.id);
                return (
                  <Chip key={i.id} selected={on} disabled={!on && !fitsWith(draft.kind, i, items)} onChange={(next) => set({ itemIds: next ? [...draft.itemIds, i.id] : draft.itemIds.filter((id) => id !== i.id) })}>
                    {i.name}
                  </Chip>
                );
              })}
            </View>
          )}
          {problem?.field === 'item' ? (
            <Text variant="caption" color="danger" accessibilityRole="alert">
              {problem.message}
            </Text>
          ) : !editing && choices.length > 1 ? (
            <Text variant="caption" color="inkMuted">
              {draft.kind === 'KEEP' ? 'One or several. With several, a day counts once you’ve done all of them that fall on it.' : 'One or several, as long as they’re counted the same way.'}
            </Text>
          ) : null}
        </View>
      )}
      <TextField
        label="What to call it"
        value={draft.title}
        placeholder={draft.kind === 'STEPS' ? 'Memorise Surah Al-Mulk' : 'A name for this goal'}
        maxLength={GOAL_TITLE_MAX}
        onChangeText={(title) => set({ title, ownTitle: true })}
        error={problem?.field === 'title' ? problem.message : undefined}
        autoCapitalize="sentences"
      />

      {draft.kind === 'STEPS' ? (
        <View style={styles.group}>
          <SectionTitle>Milestones, in order</SectionTitle>
          {draft.steps.map((s, i) => (
            <View key={s.id} style={styles.step}>
              <View style={styles.stepField}>
                <TextField label={`Milestone ${i + 1}`} value={s.title} placeholder={i === 0 ? 'The first ten verses' : undefined} maxLength={GOAL_TITLE_MAX} onChangeText={(t) => moveStep(i, t)} />
              </View>
              {draft.steps.length > 1 ? <IconButton icon="close" label={`Remove milestone ${i + 1}`} onPress={() => set({ steps: draft.steps.filter((_, j) => j !== i) })} /> : null}
            </View>
          ))}
          {problem?.field === 'steps' ? (
            <Text variant="caption" color="danger" accessibilityRole="alert">
              {problem.message}
            </Text>
          ) : null}
          {draft.steps.length < GOAL_STEPS_MAX ? (
            <Button variant="quiet" size="md" icon="plus" onPress={addStep}>
              Add a milestone
            </Button>
          ) : null}
        </View>
      ) : null}

      <View style={styles.group}>
        <SectionTitle note={draft.endDate ? `Until ${longDay(draft.endDate)}` : undefined}>{draft.kind === 'KEEP' ? 'For how long' : 'By when, if it matters'}</SectionTitle>
        <GlideRow label="For how long" style={styles.chips}>
          {UNTIL[draft.kind].map((u) => (
            <Chip key={u.value} opens={u.value === 'date'} selected={draft.until === u.value} onChange={() => (u.value === 'date' ? onPickDay() : set({ until: u.value }))}>
              {u.label}
            </Chip>
          ))}
        </GlideRow>
      </View>

      {draft.kind === 'KEEP' && items.length ? (
        <CountRow label={`${draft.target} of ${most} days`} caption={items.every((i) => i.kind !== 'PRAYERS') && draft.target < most ? 'Leaves room for the hard days' : undefined}>
          <Stepper label="Days" value={Math.min(draft.target, most)} min={1} max={most} unit="day" typed onChange={(target) => set({ target, ownTarget: true })} />
        </CountRow>
      ) : null}
      {draft.kind === 'REACH' && unit ? (
        <View style={styles.group}>
          <SectionTitle>How much in all</SectionTitle>
          <GlideRow label="Common totals" style={styles.chips}>
            {TOTALS.filter((n) => n !== 604 || unit.unit === 'PAGES').map((n) => (
              <Chip key={n} selected={draft.target === n} onChange={() => set({ target: n })} accessibilityLabel={amountWords(unit, n)}>
                {String(n)}
              </Chip>
            ))}
          </GlideRow>
          <CountRow label={amountWords(unit, draft.target)} caption="Counted from today">
            <Stepper label="Total" value={draft.target} min={1} max={1_000_000} step={5} typed unit={unitNoun(unit, 1)} unitPlural={unitNoun(unit, 2)} onChange={(target) => set({ target })} />
          </CountRow>
        </View>
      ) : null}
    </Sheet>
  );
}

// ── Looking at one ────────────────────────────────────────────────────────────

export interface GoalDetailSheetProps {
  visible: boolean;
  goal: Goal | null;
  items: readonly RoutineItem[];
  today: Day;
  onStep: (stepId: string, done: boolean) => void;
  onEdit: () => void;
  /** Set the next one: longer, or bigger. */
  onAgain: () => void;
  onEnd: () => void;
  onRemove: () => void;
  /** It stood still for some days: its last day moves by as many. */
  onMoveEnd: (endDate: Day) => void;
  onClose: () => void;
  onClosed?: () => void;
}

export function GoalDetailSheet({ visible, goal, items, today, onStep, onEdit, onAgain, onEnd, onRemove, onMoveEnd, onClose, onClosed }: GoalDetailSheetProps) {
  const styles = useStyles();
  if (!goal) return <Sheet visible={visible} title="" onClose={onClose} onClosed={onClosed} />;
  const state = goalState(goal, today);
  const { words, next } = goalLines(goal, today);
  const open = state === 'open';
  const later = goal.endDate && goal.pausedDays ? minDay(shiftDay(goal.endDate, goal.pausedDays), latestEnd(goal.startDate)) : null;
  return (
    <Sheet
      visible={visible}
      size="large"
      title={goal.title}
      onClose={onClose}
      onClosed={onClosed}
      actions={
        <>
          {open ? (
            <Button variant="secondary" size="lg" block onPress={onEdit}>
              Change this goal
            </Button>
          ) : (
            <Button variant="primary" size="lg" block onPress={onAgain}>
              {state === 'reached' ? 'Set the next one' : 'Start it again'}
            </Button>
          )}
          {state === 'reached' || state === 'over' ? null : (
            <Button variant="quiet" size="lg" block onPress={onEnd}>
              {open ? 'Let it go for now' : 'Take it up where it was'}
            </Button>
          )}
          <Button variant="quiet" size="lg" block onPress={onRemove}>
            Delete this goal
          </Button>
        </>
      }
    >
      {state === 'reached' ? (
        <Notice tone="success" icon="check" title="You reached it">
          Alhamdulillah. Everything that got you here is kept in your Rhythm.
        </Notice>
      ) : state === 'over' ? (
        <Notice icon="rhythm" title={goal.value > 0 ? `You did ${goalDone(goal)}` : 'You can begin again today'}>
          {goal.value > 0 ? 'Its days have gone by, and what you did in them still counts. Start it again whenever you’re ready.' : 'Its days have gone by, and nothing is closed to you. Start it again, smaller if that helps.'}
        </Notice>
      ) : null}
      <View style={styles.group}>
        <GoalBar goal={goal} />
        <Text tabular>{words}</Text>
        {next && open ? (
          <Text variant="caption" color="inkMuted" tabular>
            {next}
          </Text>
        ) : null}
        {items.length ? (
          <Text variant="caption" color="inkMuted">
            {goal.kind === 'REACH' ? `Adds up from ${namesOf(items)}` : items.length === 1 ? `Counts each day you do “${items[0]!.name}”` : `A day counts when you do all of these that are asked on it: ${items.map((i) => i.name).join(', ')}`}
          </Text>
        ) : null}
      </View>
      {goal.pausedDays && later && (open || state === 'over') ? (
        <Notice icon="clock" title={`It stood still for ${goal.pausedDays} ${goal.pausedDays === 1 ? 'day' : 'days'}`} actionLabel={`Move its last day to ${shortDay(later, today)}`} onAction={() => onMoveEnd(later)}>
          Nothing was asked of you then, so you can have those days back.
        </Notice>
      ) : null}
      <View style={styles.group}>
        <SectionTitle>Milestones</SectionTitle>
        <View style={styles.card} accessibilityRole="list" accessibilityLabel="Milestones">
          {goal.milestones.map((m, i) => {
            const own = goal.kind === 'STEPS';
            const step = goal.steps[i];
            const name = own ? m.title! : capital(goal.kind === 'KEEP' ? `${m.at} ${m.at === 1 ? 'day' : 'days'}` : amountWords(measureOf(goal), m.at));
            const mark = own ? null : capital(markWords(m.at, goal.target));
            const done = m.reachedOn !== null;
            const when = done ? `Reached ${shortDay(m.reachedOn!, today)}` : null;
            return (
              <CheckRow
                key={own ? step!.id : m.at}
                state={done ? 'done' : 'open'}
                markLabel={`${name}: ${done ? 'Reached' : 'Not yet'}`}
                onMark={own && state !== 'letGo' ? () => onStep(step!.id, !done) : undefined}
                divider={i > 0}
              >
                <View style={styles.words}>
                  <Text color={done ? 'inkMuted' : 'ink'}>{name}</Text>
                  {when || (mark && goal.target > 4) ? (
                    <Text variant="caption" color="inkMuted">
                      {[goal.target > 4 ? mark : null, when].filter(Boolean).join(' · ')}
                    </Text>
                  ) : null}
                </View>
              </CheckRow>
            );
          })}
        </View>
      </View>
    </Sheet>
  );
}

const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

const useStyles = makeStyles((t) => ({
  group: { gap: t.space[2] },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: t.space[2] },
  step: { flexDirection: 'row', alignItems: 'flex-end', gap: t.space[1] },
  stepField: { flex: 1, minWidth: 0 },
  card: { backgroundColor: t.colors.surface, borderWidth: 1, borderColor: t.colors.line, borderRadius: t.radius.md, overflow: 'hidden' },
  words: { flex: 1, minWidth: 0 },
}));
