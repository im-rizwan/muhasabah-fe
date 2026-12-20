import { Button } from '@/components/ui/Button';
import { Chip } from '@/components/ui/Chip';
import { SelectField } from '@/components/ui/SelectField';
import { Sheet } from '@/components/ui/Sheet';
import { TextField } from '@/components/ui/TextField';
import { View } from 'react-native';
import { makeStyles } from '@/theme';
import { shortDayValue, type Day } from '@/features/shared/dates';
import { countError, countText, parseCount, PRESETS } from '../dhikr';
import { SheetCaption } from '@/features/shared/FormParts';

/** The Type a number form; kept by the section so it survives a trip to "Which day". */
export interface DhikrCountDraft {
  /** Set when editing a logged count. */
  id: string | null;
  /** The day it was logged on, before this edit. */
  prevDate: Day | null;
  typeId: string;
  typeName: string;
  text: string;
  date: Day;
}

/** "today", "yesterday" or "Sunday 13 December", as the caption and the edit title say it. */
export function dayWord(day: Day, now: Date = new Date()): string {
  const v = shortDayValue(day, now);
  return v === 'Today' || v === 'Yesterday' ? v.toLowerCase() : v;
}

/** "Save 1,000 Istighfar", or "Save Istighfar" while the number can't be saved (DK-Number-error). */
export function typedSaveLabel(n: number | null, name: string): string {
  return n !== null && !countError(n) ? `Save ${countText(n)} ${name}` : `Save ${name}`;
}

export interface DhikrCountSheetProps {
  visible: boolean;
  draft: DhikrCountDraft;
  onDraft: (d: DhikrCountDraft) => void;
  onChooseDay: () => void;
  onSave: (count: number) => void;
  onClear: () => void;
  onClose: () => void;
  onClosed?: () => void;
}

/** DK-Number, DK-Number-error, DK-Edit: a count from a tasbih or fingers, for any day. */
export function DhikrCountSheet({ visible, draft, onDraft, onChooseDay, onSave, onClear, onClose, onClosed }: DhikrCountSheetProps) {
  const styles = useStyles();
  const editing = !!draft.id;
  const n = parseCount(draft.text);
  const error = draft.text.trim() ? countError(n) : undefined;
  const canSave = n !== null && !countError(n);

  function save() {
    if (canSave && n !== null) onSave(n);
  }

  return (
    <Sheet
      visible={visible}
      title={editing ? `${draft.typeName}, ${dayWord(draft.prevDate ?? draft.date)}` : 'Type a number'}
      onClose={onClose}
      onClosed={onClosed}
      actions={
        <>
          <Button variant="primary" size="lg" block disabled={!canSave} onPress={save}>
            {editing ? 'Save changes' : typedSaveLabel(n, draft.typeName)}
          </Button>
          {editing ? (
            <Button variant="quiet" size="lg" block onPress={onClear}>
              Clear this log
            </Button>
          ) : null}
          <Button variant="quiet" size="lg" block onPress={onClose}>
            Cancel
          </Button>
        </>
      }
    >
      <SheetCaption>{`${draft.typeName} · ${dayWord(draft.date)}`}</SheetCaption>
      <TextField
        label="How many"
        value={draft.text}
        onChangeText={(text) => onDraft({ ...draft, text })}
        keyboardType="number-pad"
        inputMode="numeric"
        maxLength={7}
        error={error}
        returnKeyType="done"
        onSubmitEditing={save}
      />
      <View style={styles.chips} accessibilityRole="radiogroup" accessibilityLabel="Common counts">
        {PRESETS.map((p) => (
          <Chip key={p} selected={n === p} onChange={() => onDraft({ ...draft, text: String(p) })}>
            {String(p)}
          </Chip>
        ))}
      </View>
      <SelectField label="Day" icon="today" value={shortDayValue(draft.date)} onPress={onChooseDay} />
    </Sheet>
  );
}

const useStyles = makeStyles((t) => ({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: t.space[2] },
}));
