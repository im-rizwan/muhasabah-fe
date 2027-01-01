import { useEffect, useState, type ReactNode } from 'react';
import { View } from 'react-native';
import { Button } from '@/components/ui/Button';
import { GlideRow } from '@/components/glide/GlideRow';
import { Chip } from '@/components/ui/Chip';
import { IconButton } from '@/components/ui/IconButton';
import { ListRow } from '@/components/ui/ListGroup';
import { SectionTitle } from '@/components/ui/SectionTitle';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { SelectField } from '@/components/ui/SelectField';
import { Sheet } from '@/components/ui/Sheet';
import { Stepper } from '@/components/ui/Stepper';
import { Switch } from '@/components/ui/Switch';
import { Text } from '@/components/ui/Text';
import { TextField } from '@/components/ui/TextField';
import { makeStyles } from '@/theme';
import type { RoutineKind, RoutineUnit } from '@/api/routine';
import { inGlasses } from '@/features/reminders/fit';
import { HabitReminderPicker } from '@/features/reminders/ui/HabitReminderPicker';
import { CountRow, SheetCaption } from '@/features/shared/FormParts';
import { draftProblem, habitOfDraft, NAME_MAX, STEPS_MAX, whenProblem, WORD_MAX, type ItemDraft } from '../draft';
import { canMove, isIbadahByItself } from '../ibadah';
import { amountWords, COUNT, FIVE, isSimple, MAX_SIZE, PART_WORDS, PARTS, PRAYER_NAMES, sizeLabel, sizesOf, stepOf, unitNoun, UNITS_OF, whenOf, whenWords } from '../logic';
import { anyWords, ANY_OF, countsLogs, PERIODS, STARTERS } from '../starters';
import { HowOften } from './HowOften';

const UNIT_LABEL: Record<RoutineUnit, string> = {
  PRAYERS: 'Prayers',
  VERSES: 'Verses',
  PAGES: 'Pages',
  MINUTES: 'Minutes',
  COUNT: 'A count',
  RAKAHS: 'Rakahs',
  STEPS: 'A list',
  TIMES: 'Done or not',
  KM: 'Kilometres',
  LAPS: 'Laps',
  REPS: 'Repetitions',
  WALKED: 'Steps',
};
/** Kinds whose count can be called by a word of the person's own. */
const WORDED: readonly RoutineKind[] = ['CUSTOM', 'FOOD', 'SKILL'];
/** Where each unit starts when it's chosen. */
const FIRST_SIZE: Record<RoutineUnit, number> = { PRAYERS: 5, VERSES: 5, PAGES: 1, MINUTES: 10, COUNT: 33, RAKAHS: 2, STEPS: 1, TIMES: 1, KM: 2, LAPS: 10, REPS: 20, WALKED: 5000 };

const draftWhen = (d: ItemDraft) => (whenProblem(d) ? undefined : whenWords(whenOf(d)));

/** A name one like it could have. */
const exampleOf = (d: ItemDraft) => (d.unit === 'STEPS' ? 'My morning adhkar' : (STARTERS.find((s) => s.example && s.kind === d.kind && s.unit !== 'STEPS')?.example ?? 'Read before bed'));

/** Another routine, whose size of the thing is being changed. */
export interface InVersion {
  name: string;
  /** The main routine doesn't have it, so its name and time are changed here too. */
  only: boolean;
  /** What the main routine asks of it, in words; null when it isn't there. */
  main: string | null;
  /** What is chosen here asks for more than the main routine does, so it counts. */
  adds: boolean;
  /** Changing that one instead. */
  onMain?: () => void;
  onTakeOut?: () => void;
}
/** Which routines it is in: the main one, or any of the others. */
export interface InRoutines {
  options: readonly { id: string; name: string }[];
  /** None: the main one. */
  chosen: readonly string[];
  onChange: (ids: string[]) => void;
}

export interface ItemSheetProps {
  visible: boolean;
  draft: ItemDraft;
  onDraft: (d: ItemDraft) => void;
  /** Its name as saved, for the title when changing it. */
  savedName: string;
  /** The name of the list item it counts, or null: any. */
  refName: string | null;
  /** Said under the title when a change starts tomorrow. */
  note?: string;
  onChooseRef: () => void;
  onAddStep: () => void;
  onEditStep: (index: number) => void;
  onSave: () => void;
  /** Setting it up on the first page, where all of them are saved together and "Try it for" is asked once. */
  inList?: { onLeaveOut?: () => void };
  version?: InVersion;
  /** Once there is more than the main one. */
  routines?: InRoutines;
  paused?: boolean;
  onPause?: () => void;
  onArchive?: () => void;
  /** Its place in the day, for every day: "After Asr". */
  place?: { words: string; up: boolean; down: boolean };
  onMove?: (way: -1 | 1) => void;
  onClose: () => void;
  onClosed?: () => void;
}

/** Adding something to the routine, or changing its size, days or name. */
export function ItemSheet({ visible, draft, onDraft, savedName, refName, note, onChooseRef, onAddStep, onEditStep, onSave, inList, version, routines, paused, onPause, onArchive, place, onMove, onClose, onClosed }: ItemSheetProps) {
  const styles = useStyles();
  const [tried, setTried] = useState(false);
  useEffect(() => {
    if (visible) setTried(false);
  }, [visible]);
  const editing = draft.id !== null;
  const problem = tried ? draftProblem(draft) : null;
  // A thing of the main routine has its name and time there: here it is only another size
  const words = !version || version.only;
  const set = (part: Partial<ItemDraft>) => onDraft({ ...draft, ...part });

  const ibadah = draft.ibadah ?? isIbadahByItself(draft);
  const units = UNITS_OF[draft.kind];
  const sizes = sizesOf(draft.kind, draft.unit);
  const night = draft.kind === 'SLEEP' && draft.unit === 'MINUTES';
  const glasses = inGlasses(draft);
  const step = night ? 15 : stepOf(draft.unit, draft.target);
  const choose = (unit: RoutineUnit) => unit !== draft.unit && set({ unit, target: draft.kind === 'SLEEP' && unit === 'MINUTES' ? 420 : draft.kind === 'FOOD' && unit === 'COUNT' ? 8 : FIRST_SIZE[unit] });

  // Its buttons stay on screen while it slides away: a second press then does nothing
  const once = (action: () => void) => () => {
    if (visible) action();
  };
  const save = once(() => (draftProblem(draft) ? setTried(true) : onSave()));

  return (
    <Sheet
      visible={visible}
      // A list can show dhikr: sacred words never sit on glass
      solid
      size="large"
      title={editing ? savedName : draft.name.trim() || `Add to ${routines?.options.find((o) => o.id === routines.chosen[0])?.name ?? 'your routine'}`}
      onClose={onClose}
      onClosed={onClosed}
      actions={
        <>
          <Button variant="primary" size="lg" block onPress={save}>
            {editing ? 'Save changes' : inList ? 'Done' : routines?.chosen.length ? 'Add it' : 'Add to my routine'}
          </Button>
          {inList?.onLeaveOut ? (
            <Button variant="quiet" size="lg" block onPress={once(inList.onLeaveOut)}>
              Leave it out
            </Button>
          ) : null}
          {version?.onMain ? (
            <Button variant="quiet" size="lg" block onPress={once(version.onMain)}>
              Change it in my main routine
            </Button>
          ) : null}
          {version?.onTakeOut ? (
            <Button variant="quiet" size="lg" block onPress={once(version.onTakeOut)}>
              {`Take it out of ${version.name}`}
            </Button>
          ) : null}
          {editing && onPause ? (
            <Button variant="quiet" size="lg" block onPress={once(onPause)}>
              {paused ? 'Take it up again' : draft.kind === 'PRAYERS' ? 'Stop counting them for now' : 'Pause it for now'}
            </Button>
          ) : null}
          {editing && onArchive ? (
            <Button variant="quiet" size="lg" block onPress={once(onArchive)}>
              Take it out of my routine
            </Button>
          ) : null}
        </>
      }
    >
      {note ? <SheetCaption>{note}</SheetCaption> : null}
      {version && !version.only ? (
        <SheetCaption>
          {version.adds
            ? `While ${version.name} is on. Your main routine has ${version.main}.`
            : `Your main routine asks for ${version.main}, and it’s always on. ${version.name} can only ask for more.`}
        </SheetCaption>
      ) : null}
      {words ? (
      <TextField
        label="What to call it"
        value={draft.name}
        onChangeText={(name) => set({ name })}
        placeholder={exampleOf(draft)}
        maxLength={NAME_MAX}
        autoCapitalize="sentences"
        error={problem?.field === 'name' ? problem.message : undefined}
      />
      ) : null}

      {draft.kind === 'PRAYERS' ? (
        <Group title="Which prayers" error={problem?.field === 'prayers' ? problem.message : undefined}>
          <View style={styles.chips}>
            {FIVE.map((p) => (
              <Chip
                key={p}
                selected={draft.prayers.includes(p)}
                onChange={(on) => set({ prayers: FIVE.filter((x) => (x === p ? on : draft.prayers.includes(x))) })}
              >
                {PRAYER_NAMES[p]}
              </Chip>
            ))}
          </View>
          <Text variant="caption" color="inkMuted">
            All five always stay on Today. This is which of them your reports look at.
          </Text>
        </Group>
      ) : (
        <Group title="How much" error={problem?.field === 'steps' ? problem.message : undefined}>
          {units.length > 1 ? (
            units.length > 3 ? (
              <GlideRow label="Counted in" style={styles.chips}>
                {units.map((u) => (
                  <Chip key={u} selected={draft.unit === u} onChange={() => choose(u)}>
                    {u === 'COUNT' && WORDED.includes(draft.kind) ? 'My own count' : UNIT_LABEL[u]}
                  </Chip>
                ))}
              </GlideRow>
            ) : (
              <SegmentedControl
                block
                label="Counted in"
                options={units.map((u) => ({ value: u, label: u === 'MINUTES' && draft.kind === 'SLEEP' ? 'Hours' : UNIT_LABEL[u] }))}
                value={draft.unit}
                onChange={choose}
              />
            )
          ) : null}

          {draft.unit === 'STEPS' ? (
            <View style={styles.list}>
              {draft.steps.map((s, i) => (
                <ListRow
                  key={s.id}
                  title={s.name}
                  subtitle={amountWords(COUNT, s.count)}
                  onPress={() => onEditStep(i)}
                  divider={i > 0}
                />
              ))}
              {draft.steps.length < STEPS_MAX ? (
                <ListRow icon="plus" title="Add a dhikr" tone="action" onPress={onAddStep} divider={draft.steps.length > 0} />
              ) : null}
            </View>
          ) : sizes ? (
            <>
              {draft.unit === 'COUNT' && WORDED.includes(draft.kind) ? (
                <TextField
                  label="What you count"
                  value={draft.word ?? ''}
                  onChangeText={(word) => set({ word: word || undefined })}
                  placeholder={draft.kind === 'FOOD' ? 'glasses' : draft.kind === 'SKILL' ? 'words' : 'chapters'}
                  maxLength={WORD_MAX}
                  autoCapitalize="none"
                  error={problem?.field === 'word' ? problem.message : undefined}
                />
              ) : null}
              {glasses ? (
                <Button size="sm" onPress={() => set(glasses)}>
                  {`Count it as ${amountWords({ unit: 'COUNT', word: glasses.word }, glasses.target)}, easier to log`}
                </Button>
              ) : null}
              <GlideRow label="Common sizes" style={styles.chips}>
                {sizes.map((n) => (
                  <Chip key={n} selected={draft.target === n} onChange={() => set({ target: n })} accessibilityLabel={amountWords(draft, n)}>
                    {sizeLabel(draft.kind, n)}
                  </Chip>
                ))}
              </GlideRow>
              <CountRow label={amountWords(draft, draft.target)} caption={night ? 'Each night' : `${draft.perWeek || draft.every || draft.month ? 'Each time' : 'Each day'}. Press the number to type it`}>
                <Stepper
                  label={night ? 'Sleep' : UNIT_LABEL[draft.unit]}
                  value={draft.target}
                  onChange={(target) => set({ target })}
                  step={step}
                  min={night ? 60 : 1}
                  max={night ? 900 : MAX_SIZE}
                  typed
                  format={night ? (n) => sizeLabel('SLEEP', n) : undefined}
                  unit={unitNoun(draft, 1)}
                  unitPlural={unitNoun(draft, 2)}
                />
              </CountRow>
            </>
          ) : isSimple(draft) ? (
            <Text variant="caption" color="inkMuted">
              One tap when it’s done.
            </Text>
          ) : null}
        </Group>
      )}

      {words && ANY_OF[draft.kind] && draft.unit !== 'STEPS' && countsLogs(draft) ? (
        <SelectField label="Counts by itself when you log" value={refName ?? anyWords(draft)} onPress={onChooseRef} />
      ) : null}

      {/* The five prayers are every day's */}
      {draft.kind === 'PRAYERS' ? null : (
      <Group title="How often" note={draftWhen(draft)} error={problem?.field === 'days' ? problem.message : undefined}>
        <HowOften key={draft.id ?? 'new'} isNew={!editing} value={whenOf(draft)} fast={draft.kind === 'FASTING'} onChange={(when) => when && set({ perWeek: undefined, every: undefined, month: undefined, ...when, days: [...when.days] })} />
      </Group>
      )}

      {!words || draft.kind === 'PRAYERS' ? null : (
        <Group title="When">
          <GlideRow label="When" style={styles.chips}>
            {PARTS.map((p) => (
              <Chip key={p} selected={draft.part === p} onChange={() => set({ part: p })}>
                {PART_WORDS[p]}
              </Chip>
            ))}
          </GlideRow>
        </Group>
      )}

      {!words || !canMove(draft.kind) ? null : (
        <Switch
          label="Show it with your ibadah"
          description={`On Today, ${ibadah ? 'it stands under the five prayers' : 'it stands under Routine'}.`}
          checked={ibadah}
          onChange={(on) => set({ ibadah: on })}
        />
      )}

      {!words || draft.kind === 'PRAYERS' ? null : <HabitReminderPicker habit={habitOfDraft(draft)} value={draft.remind ?? null} onChange={(remind) => set({ remind, remindChosen: true })} />}

      {editing && place && onMove ? (
        <CountRow label="Its place in your day" caption={place.words}>
          <Mover onMove={onMove} up={place.up} down={place.down} />
        </CountRow>
      ) : null}

      {routines ? (
        <Group title="Which routine">
          <View style={styles.chips}>
            <Chip selected={!routines.chosen.length} onChange={() => routines.onChange([])}>
              Main routine
            </Chip>
            {routines.options.map((o) => (
              <Chip key={o.id} selected={routines.chosen.includes(o.id)} onChange={(on) => routines.onChange(on ? [...routines.chosen, o.id] : routines.chosen.filter((id) => id !== o.id))}>
                {o.name}
              </Chip>
            ))}
          </View>
          <Text variant="caption" color="inkMuted">
            {!routines.chosen.length ? 'Your main routine is always on.' : routines.chosen.length > 1 ? 'It’s asked while any of them is on, and shows once.' : 'It’s asked while that one is on.'}
          </Text>
        </Group>
      ) : null}

      {editing || inList || routines?.chosen.length ? null : (
        <Group title="Try it for">
          <GlideRow label="Try it for" style={styles.chips}>
            {PERIODS.map((p) => (
              <Chip key={p.value} selected={draft.period === p.value} onChange={() => set({ period: p.value })}>
                {p.label}
              </Chip>
            ))}
          </GlideRow>
          <Text variant="caption" color="inkMuted">
            {draft.period === 'none' ? 'It stays until you change it.' : 'You’ll see how it went at the end, and choose what comes next.'}
          </Text>
        </Group>
      )}
    </Sheet>
  );
}

/** One place up or down in a list. */
export function Mover({ onMove, up, down }: { onMove: (way: -1 | 1) => void; up: boolean; down: boolean }) {
  const styles = useStyles();
  return (
    <View style={styles.move}>
      {/* The icon set has one arrow, pointing down */}
      <View style={styles.up}>
        <IconButton icon="chevron-down" label="Move it up" disabled={!up} onPress={() => onMove(-1)} />
      </View>
      <IconButton icon="chevron-down" label="Move it down" disabled={!down} onPress={() => onMove(1)} />
    </View>
  );
}

function Group({ title, note, error, children }: { title: string; note?: string; error?: string; children: ReactNode }) {
  const styles = useStyles();
  return (
    <View style={styles.group}>
      <SectionTitle note={note}>{title}</SectionTitle>
      {children}
      {error ? (
        <Text variant="caption" color="danger" accessibilityRole="alert">
          {error}
        </Text>
      ) : null}
    </View>
  );
}

// ── One dhikr of a list ───────────────────────────────────────────────────────

export interface StepDraft {
  /** Its place in the list; null: being added. */
  index: number | null;
  id: string;
  name: string;
  refId: string | null;
  count: number;
}

const STEP_COUNTS = [1, 3, 7, 10, 33, 100];

export interface StepSheetProps {
  visible: boolean;
  draft: StepDraft;
  onDraft: (d: StepDraft) => void;
  types: { id: string; name: string }[];
  onSave: () => void;
  onRemove: () => void;
  onMove: (way: -1 | 1) => void;
  canMove: { up: boolean; down: boolean };
  onClose: () => void;
  onClosed?: () => void;
}

/** Choosing a dhikr for the list, or writing one, and how many times. */
export function StepSheet({ visible, draft, onDraft, types, onSave, onRemove, onMove, canMove, onClose, onClosed }: StepSheetProps) {
  const styles = useStyles();
  const [error, setError] = useState(false);
  useEffect(() => {
    if (visible) setError(false);
  }, [visible]);
  const editing = draft.index !== null;
  const once = (action: () => void) => () => {
    if (visible) action();
  };
  return (
    <Sheet
      visible={visible}
      solid
      size="large"
      title={editing ? draft.name || 'A dhikr' : 'Add a dhikr'}
      onClose={onClose}
      onClosed={onClosed}
      actions={
        <>
          <Button variant="primary" size="lg" block onPress={once(() => (draft.name.trim() ? onSave() : setError(true)))}>
            {editing ? 'Done' : 'Add to the list'}
          </Button>
          {editing ? (
            <Button variant="quiet" size="lg" block onPress={once(onRemove)}>
              Take it off the list
            </Button>
          ) : null}
        </>
      }
    >
      <Group title="From your dhikr">
        <GlideRow label="From your dhikr" style={styles.chips}>
          {types.map((t) => (
            <Chip key={t.id} selected={draft.refId === t.id} onChange={() => onDraft({ ...draft, refId: t.id, name: t.name })}>
              {t.name}
            </Chip>
          ))}
        </GlideRow>
      </Group>
      <TextField
        label="Or in your own words"
        value={draft.refId ? '' : draft.name}
        placeholder="Ayat al-Kursi"
        maxLength={NAME_MAX}
        onChangeText={(name) => onDraft({ ...draft, refId: null, name })}
        error={error && !draft.name.trim() ? 'Choose one, or write it' : undefined}
      />
      <Group title="How many times">
        <GlideRow label="How many times" style={styles.chips}>
          {STEP_COUNTS.map((n) => (
            <Chip key={n} selected={draft.count === n} onChange={() => onDraft({ ...draft, count: n })}>
              {String(n)}
            </Chip>
          ))}
        </GlideRow>
        <CountRow label={amountWords(COUNT, draft.count)}>
          <Stepper label="Times" value={draft.count} min={1} max={MAX_SIZE} typed onChange={(count) => onDraft({ ...draft, count })} />
        </CountRow>
      </Group>
      {editing && (canMove.up || canMove.down) ? (
        <CountRow label="Its place in the list">
          <Mover onMove={onMove} up={canMove.up} down={canMove.down} />
        </CountRow>
      ) : null}
    </Sheet>
  );
}

const useStyles = makeStyles((t) => ({
  group: { gap: t.space[2], alignItems: 'stretch' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: t.space[2] },
  list: { backgroundColor: t.colors.surface, borderWidth: 1, borderColor: t.colors.line, borderRadius: t.radius.md, overflow: 'hidden' },
  move: { flexDirection: 'row' },
  up: { transform: [{ rotate: '180deg' }] },
}));
