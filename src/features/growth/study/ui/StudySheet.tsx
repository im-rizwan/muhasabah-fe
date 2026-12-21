import { Button } from '@/components/ui/Button';
import { SelectField } from '@/components/ui/SelectField';
import { Sheet } from '@/components/ui/Sheet';
import { Stepper } from '@/components/ui/Stepper';
import type { ListItem } from '@/api/growth';
import { dayWithToday, type Day } from '@/features/shared/dates';
import { editTitle, formatDuration } from '../../shared/format';
import { CountRow, NoteField, TypeChips, useNoteGuard } from '@/features/shared/FormParts';
import { STUDY_MAX_MINS, STUDY_STEP } from '../logic';
import { TAP } from '@/utils/pointer';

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
  return !!d.subjectId && !!d.studyModeId && d.durationMins >= 1 && d.durationMins <= STUDY_MAX_MINS;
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
  const editing = !!draft.id;
  const note = useNoteGuard();
  return (
    <Sheet
      visible={visible}
      title={editing ? editTitle(draft.subjectName, draft.prevDate ?? draft.date) : 'Log study'}
      onClose={onClose}
      onClosed={onClosed}
      actions={
        <>
          <Button variant="primary" size="lg" block disabled={!canSaveStudy(draft)} onPress={() => note.holds(draft.notes) || onSave()}>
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
      <CountRow
        label="How long"
        caption={`${TAP} the time to type it`}
        onPressText={onTypeTime}
        textLabel={`How long, ${formatDuration(draft.durationMins)}`}
        textHint="Type the time"
        surface={false}
      >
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
      </CountRow>
      <SelectField label="Day" icon="today" value={dayWithToday(draft.date)} onPress={onChooseDay} />
      <NoteField ref={note.ref} value={draft.notes} onChangeText={(notes) => onDraft({ ...draft, notes })} placeholder="What stayed with you, if you want to remember" />
    </Sheet>
  );
}
