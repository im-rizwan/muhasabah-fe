import { useEffect, useRef, useState, type ReactNode } from 'react';
import { View, type TextInput } from 'react-native';
import { format } from 'date-fns';
import { Button } from '@/components/ui/Button';
import { GlideRow } from '@/components/glide/GlideRow';
import { Chip } from '@/components/ui/Chip';
import { ListGroup, ListRow } from '@/components/ui/ListGroup';
import { Notice } from '@/components/ui/Notice';
import { RadioGroup, type RadioOption } from '@/components/ui/RadioGroup';
import { SectionTitle } from '@/components/ui/SectionTitle';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { SelectField } from '@/components/ui/SelectField';
import { Sheet } from '@/components/ui/Sheet';
import { Text } from '@/components/ui/Text';
import { TextField } from '@/components/ui/TextField';
import type { Intention } from '@/api/intentions';
import { makeStyles } from '@/theme';
import { NoteField, PrivateLine, SheetCaption, useNoteGuard } from '@/features/shared/FormParts';
import { fromDay, longDay, shiftDay, today, type Day } from '@/features/shared/dates';
import {
  INTENTION_MAX,
  INTENTION_MIN,
  PRIORITY_OPTIONS,
  SPAN_OPTIONS,
  STATUS_OPTIONS,
  TASK_MAX,
  cleanText,
  linkedLine,
  rangeCaption,
  sameText,
  taskDayValue,
  type DayRange,
  type HoldSpan,
  type IntentionUse,
  type TaskPriority,
  type TaskStatus,
} from '../logic';

/** A label over a control, as the recipes draw "How important" and "Where it stands". */
function Labeled({ label, children }: { label: string; children: ReactNode }) {
  const styles = useStyles();
  return (
    <View style={styles.field}>
      <Text variant="label" accessibilityElementsHidden importantForAccessibility="no">
        {label}
      </Text>
      {children}
    </View>
  );
}

// ── Tasks ──────────────────────────────────────────────────────────────────────

export interface TaskDraft {
  /** null: a new task (IN-Task-add); otherwise the task opened (IN-Task-detail). */
  id: string | null;
  prevDate: Day | null;
  title: string;
  date: Day;
  intentionId: string | null;
  intentionName: string | null;
  status: TaskStatus;
  priority: TaskPriority;
  notes: string;
}

export const NO_INTENTION = 'None';
export const TASK_NAME_ERROR = 'Give the task a name';
export const TASK_TOO_LONG = `Keep it to ${TASK_MAX} characters`;

export interface TaskSheetProps {
  visible: boolean;
  /** The task's name as saved, for the title of an opened task. */
  savedTitle: string;
  draft: TaskDraft;
  onDraft: (d: TaskDraft) => void;
  onChooseDay: () => void;
  onChooseIntention: () => void;
  /** `another`: keep the sheet open for the next one. */
  onSave: (another?: boolean) => void;
  onClear: () => void;
  onClose: () => void;
  onClosed?: () => void;
}

/** IN-Task-add, IN-Task-error and IN-Task-detail. */
export function TaskSheet({ visible, savedTitle, draft, onDraft, onChooseDay, onChooseIntention, onSave, onClear, onClose, onClosed }: TaskSheetProps) {
  const styles = useStyles();
  const [error, setError] = useState<string | undefined>();
  const note = useNoteGuard();
  const title = useRef<TextInput>(null);
  const editing = draft.id !== null;
  // Most tasks are a few words and a day; the rest is one press away, and open when it holds something
  const holdsMore = !!draft.intentionId || draft.priority !== 'normal' || !!draft.notes;
  const [more, setMore] = useState(false);
  useEffect(() => {
    if (!visible) return;
    setError(undefined);
    if (editing || holdsMore) setMore(true);
    else if (!draft.title) setMore(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  function save(another = false) {
    const words = cleanText(draft.title);
    if (!words) return setError(TASK_NAME_ERROR);
    if (words.length > TASK_MAX) return setError(TASK_TOO_LONG);
    if (note.holds(draft.notes)) return;
    onSave(another);
    if (another) title.current?.focus();
  }

  const days = dayChoices();
  return (
    <Sheet
      visible={visible}
      title={editing ? savedTitle : 'Add a task'}
      size="large"
      onClose={onClose}
      onClosed={onClosed}
      actions={
        <>
          <Button variant="primary" size="lg" block onPress={() => save()}>
            {editing ? 'Save changes' : 'Add task'}
          </Button>
          {editing ? (
            <Button variant="quiet" size="lg" block onPress={onClear}>
              Clear this task
            </Button>
          ) : (
            <Button variant="quiet" size="lg" block onPress={() => save(true)}>
              Add, and write another
            </Button>
          )}
        </>
      }
    >
      {editing ? (
        <Labeled label="Where it stands">
          <SegmentedControl
            block
            label="Where it stands"
            options={STATUS_OPTIONS}
            value={draft.status}
            onChange={(status) => onDraft({ ...draft, status })}
          />
        </Labeled>
      ) : null}
      <TextField
        ref={title}
        label="Task"
        value={draft.title}
        placeholder="Groceries, a call, a form to post"
        onChangeText={(t) => {
          onDraft({ ...draft, title: t });
          if (error) setError(undefined);
        }}
        error={error}
        maxLength={TASK_MAX}
        autoCapitalize="sentences"
        returnKeyType="done"
      />
      <View style={styles.field}>
        <SectionTitle note={taskDayValue(draft.date)}>When</SectionTitle>
        <GlideRow label="When" style={styles.chips}>
          {days.map((d) => (
            <Chip key={d.day} selected={draft.date === d.day} onChange={() => onDraft({ ...draft, date: d.day })}>
              {d.label}
            </Chip>
          ))}
          <Chip icon="today" opens selected={!days.some((d) => d.day === draft.date)} onChange={onChooseDay}>
            Another day
          </Chip>
        </GlideRow>
      </View>
      {more ? (
        <>
          <SelectField label="For which intention, if any" icon="intention" value={draft.intentionName ?? NO_INTENTION} onPress={onChooseIntention} />
          <Labeled label="How important">
            <SegmentedControl block label="How important" options={PRIORITY_OPTIONS} value={draft.priority} onChange={(priority) => onDraft({ ...draft, priority })} />
          </Labeled>
          <NoteField ref={note.ref} value={draft.notes} onChangeText={(notes) => onDraft({ ...draft, notes })} placeholder="Anything you want to remember" />
        </>
      ) : (
        <View style={styles.center}>
          <Button variant="quiet" size="sm" icon="plus" onPress={() => setMore(true)}>
            An intention, importance or a note
          </Button>
        </View>
      )}
    </Sheet>
  );
}

/** Today and the next three days, as chips. */
function dayChoices(): { day: Day; label: string }[] {
  const t = today();
  return [0, 1, 2, 3].map((n) => {
    const day = shiftDay(t, n);
    return { day, label: n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : format(fromDay(day), 'EEEE') };
  });
}

// ── A task from an earlier day ────────────────────────────────────────────────

export interface CarriedSheetProps {
  visible: boolean;
  title: string;
  day: Day;
  onToday: () => void;
  onTomorrow: () => void;
  onOpen: () => void;
  onLetGo: () => void;
  onClose: () => void;
  onClosed?: () => void;
}

/** Something planned for a day that has gone: one press puts it where it fits now, or lets it go. */
export function CarriedSheet({ visible, title, day, onToday, onTomorrow, onOpen, onLetGo, onClose, onClosed }: CarriedSheetProps) {
  return (
    <Sheet visible={visible} title={title} onClose={onClose} onClosed={onClosed}>
      <SheetCaption>{`Planned for ${longDay(day)}`}</SheetCaption>
      <ListGroup>
        <ListRow icon="today" title="Put it on today" onPress={onToday} />
        <ListRow icon="moon" title="Move it to tomorrow" onPress={onTomorrow} />
        <ListRow icon="edit" title="Another day, or change it" onPress={onOpen} />
        <ListRow icon="close" title="Let it go" subtitle="It leaves your list. You can undo it." onPress={onLetGo} />
      </ListGroup>
    </Sheet>
  );
}

// ── Holding an intention ──────────────────────────────────────────────────────

export interface HoldDraft {
  /** null: a new hold (IN-Hold); otherwise the hold opened (IN-Hold-edit). */
  id: string | null;
  intentionId: string | null;
  span: HoldSpan;
  /** The days chosen under Pick dates. */
  picked: DayRange;
  /** An open-ended hold opened to edit: under Pick dates it stays open (no last day) until other dates are picked. */
  openEnd?: boolean;
  notes: string;
}

export const CHOOSE_INTENTION = 'Choose an intention to hold';

export interface HoldSheetProps {
  visible: boolean;
  /** The opened hold's intention, for its title. */
  savedName: string;
  draft: HoldDraft;
  onDraft: (d: HoldDraft) => void;
  options: RadioOption<string>[];
  /** The days the chosen chip stands for; endDate null: no last day. */
  range: { startDate: Day; endDate: Day | null };
  /** End it today: shown while the hold runs past today. */
  canEnd: boolean;
  onWriteNew: () => void;
  onPickDates: () => void;
  onSave: () => void;
  onEnd: () => void;
  onClose: () => void;
  onClosed?: () => void;
}

/** IN-Hold and IN-Hold-edit. */
export function HoldSheet({ visible, savedName, draft, onDraft, options, range, canEnd, onWriteNew, onPickDates, onSave, onEnd, onClose, onClosed }: HoldSheetProps) {
  const styles = useStyles();
  const [error, setError] = useState<string | undefined>();
  const note = useNoteGuard();
  const editing = draft.id !== null;
  useEffect(() => {
    if (visible) setError(undefined);
  }, [visible]);

  function save() {
    if (!draft.intentionId) return setError(CHOOSE_INTENTION);
    if (note.holds(draft.notes)) return;
    onSave();
  }

  return (
    <Sheet
      visible={visible}
      title={editing ? savedName : 'Hold an intention'}
      size="large"
      onClose={onClose}
      onClosed={onClosed}
      actions={
        <>
          <Button variant="primary" size="lg" block onPress={save}>
            {editing ? 'Save changes' : 'Hold this intention'}
          </Button>
          {editing && canEnd ? (
            <Button variant="quiet" size="lg" block onPress={onEnd}>
              End it today
            </Button>
          ) : null}
        </>
      }
    >
      <View style={styles.field}>
        <RadioGroup
          label="Which intention"
          options={options}
          value={draft.intentionId}
          onChange={(intentionId) => {
            setError(undefined);
            onDraft({ ...draft, intentionId });
          }}
        />
        {error ? (
          <Text variant="caption" color="danger" accessibilityRole="alert">
            {error}
          </Text>
        ) : null}
      </View>
      <View style={styles.center}>
        <Button variant="quiet" size="sm" icon="plus" onPress={onWriteNew}>
          Write a new one
        </Button>
      </View>
      <View style={styles.field} accessibilityRole="radiogroup" accessibilityLabel="For how long">
        <SectionTitle>For how long</SectionTitle>
        <GlideRow style={styles.chips}>
          {SPAN_OPTIONS.map((o) => (
            <Chip
              key={o.value}
              opens={o.value === 'dates'}
              selected={draft.span === o.value}
              onChange={() => {
                if (o.value === 'dates') onPickDates();
                else onDraft({ ...draft, span: o.value });
              }}
            >
              {o.label}
            </Chip>
          ))}
        </GlideRow>
      </View>
      <Text variant="caption" color="inkMuted" accessibilityLiveRegion="polite">
        {rangeCaption(range)}
      </Text>
      <NoteField ref={note.ref} value={draft.notes} onChangeText={(notes) => onDraft({ ...draft, notes })} placeholder="Why this, why now, if you want to remember" privateLine />
    </Sheet>
  );
}

// ── An intention ──────────────────────────────────────────────────────────────

export const INTENTION_HELPER = `In your own words, ${INTENTION_MIN} to ${INTENTION_MAX} characters`;
export const INTENTION_TOO_SHORT = `Write at least ${INTENTION_MIN} characters`;
export const INTENTION_TOO_LONG = `Keep it to ${INTENTION_MAX} characters`;
/** PROPOSED: the design draws no duplicate state for intentions; words follow LS-Item-duplicate. */
export const INTENTION_TAKEN = 'You already have this intention';
const LEAD = 'Actions are judged by their intentions. Write it the way you would say it to yourself.';

export interface IntentionSheetProps {
  visible: boolean;
  /** null: a new one (IN-New-intention); otherwise the one opened (IN-Intention-cant-remove). */
  intention: Intention | null;
  use: IntentionUse | undefined;
  /** Every intention, archived ones included: a name already used is caught before sending. */
  all: Intention[];
  onSave: (name: string) => void;
  /** An archived one with the same words comes back instead of a new one. */
  onRestore: (intention: Intention) => void;
  onRemove: () => void;
  onArchive: () => void;
  onShowTasks: () => void;
  onClose: () => void;
  onClosed?: () => void;
}

/** IN-New-intention, IN-Intention-error, and an intention opened from All your intentions (IN-Intention-cant-remove). */
export function IntentionSheet({ visible, intention, use, all, onSave, onRestore, onRemove, onArchive, onShowTasks, onClose, onClosed }: IntentionSheetProps) {
  const [name, setName] = useState('');
  const [error, setError] = useState<string | undefined>();
  const [archived, setArchived] = useState<Intention | null>(null);
  useEffect(() => {
    if (visible) {
      setName(intention?.name ?? '');
      setError(undefined);
      setArchived(null);
    }
  }, [visible, intention]);

  const inUse = !!use && (use.held > 0 || use.tasks > 0 || (intention?.usageCount ?? 0) > 0);

  function save() {
    const clean = cleanText(name);
    if (clean.length < INTENTION_MIN) return setError(INTENTION_TOO_SHORT);
    if (clean.length > INTENTION_MAX) return setError(INTENTION_TOO_LONG);
    const same = all.find((i) => i.id !== intention?.id && sameText(i.name, clean));
    // A new one with the words of one they archived: offer it back (rewording into it is refused)
    if (same?.archivedAt && !intention) {
      setArchived(same);
      return;
    }
    if (same) return setError(INTENTION_TAKEN);
    onSave(clean);
  }

  return (
    <Sheet
      visible={visible}
      title={intention ? intention.name : 'A new intention'}
      size="large"
      onClose={onClose}
      onClosed={onClosed}
      actions={
        <>
          <Button variant="primary" size="lg" block onPress={save}>
            {intention ? 'Save' : 'Save intention'}
          </Button>
          {intention ? (
            <Button variant={inUse ? 'quiet' : 'danger-quiet'} size="lg" block onPress={inUse ? onArchive : onRemove}>
              {inUse ? 'Archive intention' : 'Remove intention'}
            </Button>
          ) : null}
        </>
      }
    >
      <TextField
        label="Your intention"
        value={name}
        multiline
        onChangeText={(t) => {
          setName(t);
          if (error) setError(undefined);
          if (archived) setArchived(null);
        }}
        helper={error ? undefined : INTENTION_HELPER}
        error={error}
        maxLength={INTENTION_MAX}
        autoCapitalize="sentences"
      />
      {archived ? (
        // PROPOSED: retyping an archived one offers to bring it back
        <Notice title="You archived this one earlier" actionLabel="Bring it back" onAction={() => onRestore(archived)}>
          Bring it back to hold it and link tasks to it again. Its old tasks and holds still have it.
        </Notice>
      ) : null}
      {intention ? (
        inUse && use ? (
          <Notice title="This one can’t be removed yet" actionLabel={use.tasks ? 'Show its tasks' : undefined} onAction={use.tasks ? onShowTasks : undefined}>
            {/* PROPOSED: the design's words, with Archive (an intention in use is archived, not deleted) */}
            {`${linkedLine(use)} Archive it to take it off your list and keep it on those, or keep it as a record. Rewording it is fine.`}
          </Notice>
        ) : (
          <Text variant="caption" color="inkMuted">
            Not linked to any task or hold yet, so it can be removed.
          </Text>
        )
      ) : (
        <>
          <Text variant="caption" color="inkMuted">
            {LEAD}
          </Text>
          <PrivateLine />
        </>
      )}
    </Sheet>
  );
}

export interface RestoreSheetProps {
  visible: boolean;
  name: string;
  /** What it is still on: "Its tasks and holds still show it." */
  body: string;
  onRestore: () => void;
  onClose: () => void;
  onClosed?: () => void;
}

/** PROPOSED: an archived item, opened from its list: Bring it back. */
export function RestoreSheet({ visible, name, body, onRestore, onClose, onClosed }: RestoreSheetProps) {
  return (
    <Sheet
      visible={visible}
      title={name}
      onClose={onClose}
      onClosed={onClosed}
      actions={
        <Button variant="primary" size="lg" block onPress={onRestore}>
          Bring it back
        </Button>
      }
    >
      <Text color="inkMuted">{body}</Text>
    </Sheet>
  );
}

const useStyles = makeStyles((t) => ({
  field: { gap: t.space[2] },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: t.space[2] },
  center: { alignItems: 'center' },
  // The lock line sits space-2 under the note (margin -space-2 in IN-Hold)
}));
