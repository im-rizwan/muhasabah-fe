import { useEffect, useState, type ReactNode } from 'react';
import { View } from 'react-native';
import { Button } from '@/components/ui/Button';
import { Chip } from '@/components/ui/Chip';
import { IconButton } from '@/components/ui/IconButton';
import { ListRow } from '@/components/ui/ListGroup';
import { SectionTitle } from '@/components/ui/SectionTitle';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { SelectField } from '@/components/ui/SelectField';
import { Sheet } from '@/components/ui/Sheet';
import { Stepper } from '@/components/ui/Stepper';
import { Text } from '@/components/ui/Text';
import { TextField } from '@/components/ui/TextField';
import { makeStyles } from '@/theme';
import type { RoutineKind, RoutineUnit } from '@/api/routine';
import { CountRow, SheetCaption } from '@/features/shared/FormParts';
import { draftProblem, NAME_MAX, STEPS_MAX, WORD_MAX, type ItemDraft } from '../draft';
import { amountWords, COUNT, daysWords, EVERY_DAY, FIVE, isSimple, MAX_SIZE, PART_WORDS, PARTS, PRAYER_NAMES, sizeLabel, sizesOf, stepOf, unitNoun, UNITS_OF, weeklyWords } from '../logic';
import { anyWords, ANY_OF, countsLogs, PERIODS, STARTERS } from '../starters';
import type { ItemAs } from '../versions';
import { WeekdayPicker } from './WeekdayPicker';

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
const HOW_OFTEN = [
  { value: 'days' as const, label: 'On set days' },
  { value: 'week' as const, label: 'Times a week' },
];
/** Where each unit starts when it's chosen. */
const FIRST_SIZE: Record<RoutineUnit, number> = { PRAYERS: 5, VERSES: 5, PAGES: 1, MINUTES: 10, COUNT: 33, RAKAHS: 2, STEPS: 1, TIMES: 1, KM: 2, LAPS: 10, REPS: 20, WALKED: 5000 };

/** A name one like it could have. */
const exampleOf = (d: ItemDraft) => (d.unit === 'STEPS' ? 'My morning adhkar' : (STARTERS.find((s) => s.example && s.kind === d.kind && s.unit !== 'STEPS')?.example ?? 'Read before bed'));

/** What a version makes of the thing: its size and days there, never its name. */
export interface InVersion {
  name: string;
  /** Asked only while the version is on, so its name and time are changed here too. */
  only: boolean;
  as: ItemAs;
  onAs: (as: ItemAs) => void;
  /** Its usual size, in words, and changing that instead. */
  usual: string;
  onUsual?: () => void;
  onTakeOut?: () => void;
}
const AS: { value: ItemAs; label: string }[] = [
  { value: 'SAME', label: 'As usual' },
  { value: 'OWN', label: 'Its own' },
  { value: 'OUT', label: 'Left out' },
];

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
  /** Adding while there is a version to keep it to. */
  onlyIn?: { name: string; value: boolean; onChange: (only: boolean) => void };
  paused?: boolean;
  onPause?: () => void;
  onArchive?: () => void;
  /** Its place among the things of the same part of the day; missing when it is the only one. */
  place?: { at: number; of: number };
  onMove?: (way: -1 | 1) => void;
  onClose: () => void;
  onClosed?: () => void;
}

/** Adding something to the routine, or changing its size, days or name. */
export function ItemSheet({ visible, draft, onDraft, savedName, refName, note, onChooseRef, onAddStep, onEditStep, onSave, inList, version, onlyIn, paused, onPause, onArchive, place, onMove, onClose, onClosed }: ItemSheetProps) {
  const styles = useStyles();
  const [tried, setTried] = useState(false);
  useEffect(() => {
    if (visible) setTried(false);
  }, [visible]);
  const editing = draft.id !== null;
  const problem = tried ? draftProblem(draft) : null;
  // Only a thing that lives in one version has its name and time there; the others are changed in the routine
  const words = !version || version.only;
  const sized = !version || version.as === 'OWN';
  const set = (part: Partial<ItemDraft>) => onDraft({ ...draft, ...part });

  const units = UNITS_OF[draft.kind];
  const sizes = sizesOf(draft.kind, draft.unit);
  const night = draft.kind === 'SLEEP' && draft.unit === 'MINUTES';
  const step = night ? 15 : stepOf(draft.unit, draft.target);
  const choose = (unit: RoutineUnit) => unit !== draft.unit && set({ unit, target: draft.kind === 'SLEEP' && unit === 'MINUTES' ? 420 : draft.kind === 'FOOD' && unit === 'COUNT' ? 8 : FIRST_SIZE[unit] });

  // Its buttons stay on screen while it slides away: a second press then does nothing
  const once = (action: () => void) => () => {
    if (visible) action();
  };
  const save = once(() => (sized && draftProblem(draft) ? setTried(true) : onSave()));

  return (
    <Sheet
      visible={visible}
      // A list can show dhikr: sacred words never sit on glass
      solid
      size="large"
      title={editing ? savedName : draft.name.trim() || 'Add to your routine'}
      onClose={onClose}
      onClosed={onClosed}
      actions={
        <>
          <Button variant="primary" size="lg" block onPress={save}>
            {editing ? 'Save changes' : inList ? 'Done' : 'Add to my routine'}
          </Button>
          {inList?.onLeaveOut ? (
            <Button variant="quiet" size="lg" block onPress={once(inList.onLeaveOut)}>
              Leave it out
            </Button>
          ) : null}
          {version?.onUsual ? (
            <Button variant="quiet" size="lg" block onPress={once(version.onUsual)}>
              Change its usual size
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
        <Group title={`In ${version.name}`}>
          <SegmentedControl block label={`In ${version.name}`} options={AS} value={version.as} onChange={version.onAs} />
          <Text variant="caption" color="inkMuted">
            {version.as === 'SAME' ? version.usual : version.as === 'OUT' ? 'It isn’t asked then, and a goal that is only about it waits.' : `Your usual: ${version.usual}`}
          </Text>
        </Group>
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

      {!sized ? null : draft.kind === 'PRAYERS' ? (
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
              <View style={styles.chips} accessibilityRole="radiogroup" accessibilityLabel="Counted in">
                {units.map((u) => (
                  <Chip key={u} selected={draft.unit === u} onChange={() => choose(u)}>
                    {u === 'COUNT' && WORDED.includes(draft.kind) ? 'My own count' : UNIT_LABEL[u]}
                  </Chip>
                ))}
              </View>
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
              <View style={styles.chips} accessibilityRole="radiogroup" accessibilityLabel="Common sizes">
                {sizes.map((n) => (
                  <Chip key={n} selected={draft.target === n} onChange={() => set({ target: n })} accessibilityLabel={amountWords(draft, n)}>
                    {sizeLabel(draft.kind, n)}
                  </Chip>
                ))}
              </View>
              <CountRow label={amountWords(draft, draft.target)} caption={night ? 'Each night' : `${draft.perWeek ? 'Each time' : 'Each day'}. Press the number to type it`}>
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
      {!sized || draft.kind === 'PRAYERS' ? null : (
      <Group title="How often" note={draft.perWeek ? weeklyWords(draft.perWeek) : draft.days.length ? daysWords(draft.days) : undefined} error={problem?.field === 'days' ? problem.message : undefined}>
        <SegmentedControl
          block
          label="How often"
          options={HOW_OFTEN}
          value={draft.perWeek ? 'week' : 'days'}
          onChange={(how) => set({ perWeek: how === 'week' ? (draft.perWeek ?? 3) : undefined, ...(draft.days.length ? null : { days: [...EVERY_DAY] }) })}
        />
        {draft.perWeek ? (
          <>
            <View style={styles.chips} accessibilityRole="radiogroup" accessibilityLabel="Times a week">
              {[1, 2, 3, 4, 5, 6].map((n) => (
                <Chip key={n} selected={draft.perWeek === n} onChange={() => set({ perWeek: n })} accessibilityLabel={weeklyWords(n)}>
                  {String(n)}
                </Chip>
              ))}
            </View>
            <Text variant="caption" color="inkMuted">
              On whichever days suit you. A week begins on Monday.
            </Text>
          </>
        ) : (
          <>
            <WeekdayPicker label="On which days" days={draft.days} onChange={(days) => set({ days })} />
            {draft.days.length < 7 ? (
              <Button variant="quiet" size="sm" onPress={() => set({ days: [...EVERY_DAY] })}>
                Every day
              </Button>
            ) : null}
          </>
        )}
      </Group>
      )}

      {!words || draft.kind === 'PRAYERS' ? null : (
        <Group title="When">
          <View style={styles.chips} accessibilityRole="radiogroup" accessibilityLabel="When">
            {PARTS.map((p) => (
              <Chip key={p} selected={draft.part === p} onChange={() => set({ part: p })}>
                {PART_WORDS[p]}
              </Chip>
            ))}
          </View>
        </Group>
      )}

      {editing && place && onMove ? (
        <CountRow label="Its place in your day" caption={`${place.at} of ${place.of}`}>
          <Mover onMove={onMove} up={place.at > 1} down={place.at < place.of} />
        </CountRow>
      ) : null}

      {onlyIn && !editing && draft.kind !== 'PRAYERS' ? (
        <Group title="Keep it">
          <View style={styles.chips} accessibilityRole="radiogroup" accessibilityLabel="Keep it">
            <Chip selected={!onlyIn.value} onChange={() => onlyIn.onChange(false)}>
              All the time
            </Chip>
            <Chip selected={onlyIn.value} onChange={() => onlyIn.onChange(true)}>
              {`Only in ${onlyIn.name}`}
            </Chip>
          </View>
        </Group>
      ) : null}

      {editing || inList || onlyIn?.value ? null : (
        <Group title="Try it for">
          <View style={styles.chips} accessibilityRole="radiogroup" accessibilityLabel="Try it for">
            {PERIODS.map((p) => (
              <Chip key={p.value} selected={draft.period === p.value} onChange={() => set({ period: p.value })}>
                {p.label}
              </Chip>
            ))}
          </View>
          <Text variant="caption" color="inkMuted">
            {draft.period === 'none' ? 'It stays until you change it.' : 'You’ll see how it went at the end, and choose what comes next.'}
          </Text>
        </Group>
      )}
    </Sheet>
  );
}

/** One place up or down in a list. */
function Mover({ onMove, up, down }: { onMove: (way: -1 | 1) => void; up: boolean; down: boolean }) {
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
        <View style={styles.chips} accessibilityRole="radiogroup" accessibilityLabel="From your dhikr">
          {types.map((t) => (
            <Chip key={t.id} selected={draft.refId === t.id} onChange={() => onDraft({ ...draft, refId: t.id, name: t.name })}>
              {t.name}
            </Chip>
          ))}
        </View>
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
        <View style={styles.chips} accessibilityRole="radiogroup" accessibilityLabel="How many times">
          {STEP_COUNTS.map((n) => (
            <Chip key={n} selected={draft.count === n} onChange={() => onDraft({ ...draft, count: n })}>
              {String(n)}
            </Chip>
          ))}
        </View>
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
