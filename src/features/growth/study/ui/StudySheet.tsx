import { Pressable, View } from 'react-native';
import { Button } from '@/components/ui/Button';
import { SelectField } from '@/components/ui/SelectField';
import { Sheet } from '@/components/ui/Sheet';
import { Stepper } from '@/components/ui/Stepper';
import { Text } from '@/components/ui/Text';
import type { ListItem } from '@/api/growth';
import { makeStyles } from '@/theme';
import { dayWithToday, type Day } from '../../shared/dates';
import { editTitle, formatDuration } from '../../shared/format';
import { NoteField, noteError, TypeChips } from '../../shared/FormParts';
import { STUDY_MAX_MINS, STUDY_STEP } from '../logic';

/** The Log study form, kept by the section so it survives Which day, Add and How long. */
export interface StudyDraft {
  /** Set when editing a log. */
  id: string | null;
  prevDate: Day | null;
  subjectId: string | null;
  subjectName: string;
  studyModeId: string | null;
  studyModeName: string;
  durationMins: number;
  date: Day;
  notes: string;
}

export function canSaveStudy(d: StudyDraft): boolean {
  return !!d.subjectId && !!d.studyModeId && d.durationMins >= 1 && d.durationMins <= STUDY_MAX_MINS && !noteError(d.notes);
}

export interface StudySheetProps {
  visible: boolean;
  draft: StudyDraft;
  onDraft: (d: StudyDraft) => void;
  subjects: ListItem[];
  modes: ListItem[];
  onAddSubject: () => void;
  onAddMode: () => void;
  onTypeTime: () => void;
  onChooseDay: () => void;
  onSave: () => void;
  onClear: () => void;
  onClose: () => void;
  onClosed?: () => void;
}

/** GR-Log-study, GR-Study-edit, GR-Study-note-error. */
export function StudySheet(props: StudySheetProps) {
  const { visible, draft, onDraft, subjects, modes, onAddSubject, onAddMode, onTypeTime, onChooseDay, onSave, onClear, onClose, onClosed } = props;
  const styles = useStyles();
  const editing = !!draft.id;
  return (
    <Sheet
      visible={visible}
      title={editing ? editTitle(draft.subjectName, draft.prevDate ?? draft.date) : 'Log study'}
      onClose={onClose}
      onClosed={onClosed}
      actions={
        <>
          <Button variant="primary" size="lg" block disabled={!canSaveStudy(draft)} onPress={onSave}>
            {editing ? 'Save changes' : 'Save'}
          </Button>
          {editing ? (
            <Button variant="quiet" size="lg" block onPress={onClear}>
              Clear this log
            </Button>
          ) : null}
        </>
      }
    >
      <TypeChips
        heading="What you studied"
        types={subjects}
        value={draft.subjectId}
        onChange={(t) => onDraft({ ...draft, subjectId: t.id, subjectName: t.name })}
        addLabel="Add"
        onAdd={onAddSubject}
      />
      <TypeChips
        heading="How"
        types={modes}
        value={draft.studyModeId}
        onChange={(t) => onDraft({ ...draft, studyModeId: t.id, studyModeName: t.name })}
        addLabel="Add"
        onAdd={onAddMode}
      />
      <View style={styles.row}>
        <Pressable
          onPress={onTypeTime}
          accessibilityRole="button"
          accessibilityLabel={`How long, ${formatDuration(draft.durationMins)}`}
          accessibilityHint="Type the time"
          style={styles.rowText}
        >
          <Text variant="label">How long</Text>
          <Text variant="caption" color="inkMuted">
            Tap the time to type it
          </Text>
        </Pressable>
        <Stepper
          label="How long"
          value={draft.durationMins}
          onChange={(durationMins) => onDraft({ ...draft, durationMins })}
          step={STUDY_STEP}
          min={0}
          max={STUDY_MAX_MINS}
          unit="minute"
          suffix="min"
        />
      </View>
      <SelectField label="Day" icon="today" value={dayWithToday(draft.date)} onPress={onChooseDay} />
      <NoteField value={draft.notes} onChangeText={(notes) => onDraft({ ...draft, notes })} placeholder="What stayed with you, if you want to remember" />
    </Sheet>
  );
}

const useStyles = makeStyles((t) => ({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: t.space[3], minHeight: 56 },
  rowText: { flex: 1, minHeight: t.size.targetMin, justifyContent: 'center' },
}));
