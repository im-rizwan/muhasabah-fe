import { View } from 'react-native';
import { Button } from '@/components/ui/Button';
import { Chip } from '@/components/ui/Chip';
import { Rating } from '@/components/ui/Rating';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { SelectField } from '@/components/ui/SelectField';
import { Sheet } from '@/components/ui/Sheet';
import { Stepper } from '@/components/ui/Stepper';
import { Text } from '@/components/ui/Text';
import { TextField } from '@/components/ui/TextField';
import type { FitnessUnit, ListItem } from '@/api/growth';
import { makeStyles } from '@/theme';
import { dayWithToday, type Day } from '../../shared/dates';
import { editTitle } from '../../shared/format';
import { ChipGroup, NoteField, noteError, PrivateLine, TypeChips } from '../../shared/FormParts';
import { fitrahSaveLabel, INTENSITY_LABELS, INTENSITY_ORDER, minutesBetween, nightName, sleepHeadline, timeValue, type LocalTime } from '../logic';

/** Save and, when editing, Clear this log. */
function Actions({ editing, canSave, saveLabel = 'Save', onSave, onClear }: { editing: boolean; canSave: boolean; saveLabel?: string; onSave: () => void; onClear: () => void }) {
  return (
    <>
      <Button variant="primary" size="lg" block disabled={!canSave} onPress={onSave}>
        {editing ? 'Save changes' : saveLabel}
      </Button>
      {editing ? (
        <Button variant="quiet" size="lg" block onPress={onClear}>
          Clear this log
        </Button>
      ) : null}
    </>
  );
}

interface SheetBase {
  visible: boolean;
  onSave: () => void;
  onClear: () => void;
  onClose: () => void;
  onClosed?: () => void;
}

// ── Sleep ──────────────────────────────────────────────────────────────────────

export interface SleepDraft {
  id: string | null;
  prevDate: Day | null;
  bed: LocalTime;
  wake: LocalTime;
  /** 1 to 5, or null: nothing chosen until they choose. */
  quality: number | null;
  notes: string;
}

export interface SleepSheetProps extends SheetBase {
  draft: SleepDraft;
  onDraft: (d: SleepDraft) => void;
  /** The night's error (HL-Sleep-error), shown on Woke up. */
  error?: string;
  onChooseBed: () => void;
  onChooseWake: () => void;
}

/** HL-Log-sleep, HL-Sleep-error, HL-Sleep-edit. */
export function SleepSheet({ visible, draft, onDraft, error, onChooseBed, onChooseWake, onSave, onClear, onClose, onClosed }: SleepSheetProps) {
  const styles = useStyles();
  const editing = !!draft.id;
  return (
    <Sheet
      visible={visible}
      title={editing ? `Sleep, ${nightName(draft.prevDate ?? draft.wake.day)}` : 'Last night’s sleep'}
      onClose={onClose}
      onClosed={onClosed}
      actions={<Actions editing={editing} canSave={!error && !noteError(draft.notes)} onSave={onSave} onClear={onClear} />}
    >
      <SelectField label="Went to bed" icon="moon" value={timeValue(draft.bed)} onPress={onChooseBed} />
      <SelectField label="Woke up" icon="clock" value={timeValue(draft.wake)} error={error} onPress={onChooseWake} />
      {error ? null : (
        <Text variant="headline" accessibilityLiveRegion="polite">
          {sleepHeadline(minutesBetween(draft.bed, draft.wake))}
        </Text>
      )}
      <View style={styles.field}>
        <Text variant="label">How you slept</Text>
        <Rating
          label="How you slept, 1 to 5"
          value={draft.quality ?? undefined}
          onChange={(quality) => onDraft({ ...draft, quality })}
          lowLabel="Restless"
          highLabel="Deeply"
        />
      </View>
      <NoteField value={draft.notes} onChangeText={(notes) => onDraft({ ...draft, notes })} placeholder="Woke for tahajjud, a late night, anything" />
    </Sheet>
  );
}

// ── Movement ───────────────────────────────────────────────────────────────────

export interface MoveDraft {
  id: string | null;
  prevDate: Day | null;
  activityId: string | null;
  activityName: string;
  /** LOW, MEDIUM or HIGH. */
  intensity: (typeof INTENSITY_ORDER)[number];
  quantity: number;
  unit: FitnessUnit;
  date: Day;
  /** Kept as it is (the sheet has no note field). */
  notes: string;
}

export interface MoveSheetProps extends SheetBase {
  draft: MoveDraft;
  onDraft: (d: MoveDraft) => void;
  activities: ListItem[];
  onAdd: () => void;
  onChooseUnit: () => void;
  onChooseDay: () => void;
}

/** HL-Log-move, HL-Move-edit. */
export function MoveSheet({ visible, draft, onDraft, activities, onAdd, onChooseUnit, onChooseDay, onSave, onClear, onClose, onClosed }: MoveSheetProps) {
  const styles = useStyles();
  const editing = !!draft.id;
  return (
    <Sheet
      visible={visible}
      title={editing ? editTitle(draft.activityName, draft.prevDate ?? draft.date) : 'Log movement'}
      onClose={onClose}
      onClosed={onClosed}
      size="large"
      actions={<Actions editing={editing} canSave={!!draft.activityId && draft.quantity >= 1} onSave={onSave} onClear={onClear} />}
    >
      <TypeChips
        heading="What you did"
        types={activities}
        value={draft.activityId}
        onChange={(t) => onDraft({ ...draft, activityId: t.id, activityName: t.name })}
        addLabel="Add"
        onAdd={onAdd}
      />
      <View style={styles.field}>
        <Text variant="label">How hard it felt</Text>
        <SegmentedControl
          block
          label="How hard it felt"
          options={INTENSITY_ORDER.map((value) => ({ value, label: INTENSITY_LABELS[value]! }))}
          value={draft.intensity}
          onChange={(intensity) => onDraft({ ...draft, intensity })}
        />
      </View>
      <View style={styles.row}>
        <Text variant="label" style={styles.rowText}>
          How much
        </Text>
        <Stepper label="Amount" value={draft.quantity} onChange={(quantity) => onDraft({ ...draft, quantity })} step={5} min={0} max={1_000_000} />
      </View>
      <SelectField label="Counted in" value={draft.unit} helper="Minutes, km, laps, steps or reps" onPress={onChooseUnit} />
      <SelectField label="Day" icon="today" value={dayWithToday(draft.date)} onPress={onChooseDay} />
    </Sheet>
  );
}

// ── Food ───────────────────────────────────────────────────────────────────────

export interface FoodDraft {
  id: string | null;
  prevDate: Day | null;
  foodId: string | null;
  foodName: string;
  quantity: string;
  date: Day;
  notes: string;
}

export const FOOD_QUANTITY_MAX = 50;

export interface FoodSheetProps extends SheetBase {
  draft: FoodDraft;
  onDraft: (d: FoodDraft) => void;
  foods: ListItem[];
  onAdd: () => void;
  onChooseDay: () => void;
}

/** HL-Log-food, HL-Food-edit. */
export function FoodSheet({ visible, draft, onDraft, foods, onAdd, onChooseDay, onSave, onClear, onClose, onClosed }: FoodSheetProps) {
  const editing = !!draft.id;
  return (
    <Sheet
      visible={visible}
      title={editing ? editTitle(draft.foodName, draft.prevDate ?? draft.date) : 'Log food'}
      onClose={onClose}
      onClosed={onClosed}
      actions={<Actions editing={editing} canSave={!!draft.foodId && !noteError(draft.notes)} onSave={onSave} onClear={onClear} />}
    >
      <TypeChips
        heading="What you had"
        types={foods}
        value={draft.foodId}
        onChange={(t) => onDraft({ ...draft, foodId: t.id, foodName: t.name })}
        addLabel="Add"
        onAdd={onAdd}
      />
      <TextField
        label="How much, if you want"
        value={draft.quantity}
        onChangeText={(quantity) => onDraft({ ...draft, quantity })}
        placeholder="3, a glass, a spoonful"
        helper="In your own words"
        maxLength={FOOD_QUANTITY_MAX}
      />
      <SelectField label="Day" icon="today" value={dayWithToday(draft.date)} onPress={onChooseDay} />
      <NoteField value={draft.notes} onChangeText={(notes) => onDraft({ ...draft, notes })} placeholder="Anything you want to remember" />
    </Sheet>
  );
}

// ── Fitrah ─────────────────────────────────────────────────────────────────────

export interface FitrahDraft {
  id: string | null;
  prevDate: Day | null;
  practices: { id: string; name: string }[];
  date: Day;
  notes: string;
}

export interface FitrahSheetProps extends SheetBase {
  draft: FitrahDraft;
  onDraft: (d: FitrahDraft) => void;
  practices: ListItem[];
  onAdd: () => void;
  onChooseDay: () => void;
}

/** HL-Log-fitrah ("Fitrah · several at once"), HL-Fitrah-edit. */
export function FitrahSheet({ visible, draft, onDraft, practices, onAdd, onChooseDay, onSave, onClear, onClose, onClosed }: FitrahSheetProps) {
  const editing = !!draft.id;
  const chosen = new Set(draft.practices.map((p) => p.id));
  function toggle(p: ListItem) {
    onDraft({ ...draft, practices: chosen.has(p.id) ? draft.practices.filter((x) => x.id !== p.id) : [...draft.practices, { id: p.id, name: p.name }] });
  }
  return (
    <Sheet
      visible={visible}
      title={editing ? editTitle('Fitrah', draft.prevDate ?? draft.date) : 'Fitrah'}
      onClose={onClose}
      onClosed={onClosed}
      actions={
        <Actions editing={editing} canSave={draft.practices.length > 0} saveLabel={fitrahSaveLabel(draft.practices.length)} onSave={onSave} onClear={onClear} />
      }
    >
      <ChipGroup heading="What you did · pick all that apply">
        {practices.map((p) => (
          <Chip key={p.id} selected={chosen.has(p.id)} onChange={() => toggle(p)}>
            {p.name}
          </Chip>
        ))}
        <Chip icon="plus" selected={false} onChange={onAdd}>
          Add
        </Chip>
      </ChipGroup>
      <SelectField label="Day" icon="today" value={dayWithToday(draft.date)} onPress={onChooseDay} />
      <PrivateLine />
    </Sheet>
  );
}

const useStyles = makeStyles((t) => ({
  field: { gap: t.space[2] },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: t.space[3], minHeight: 56 },
  rowText: { flex: 1 },
}));
