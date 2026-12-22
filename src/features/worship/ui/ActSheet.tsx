import { Button } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';
import { SelectField } from '@/components/ui/SelectField';
import { Sheet } from '@/components/ui/Sheet';
import type { ListItem } from '@/api/worship';
import { dayWithToday, longDay, today, type Day } from '@/features/shared/dates';
import { canLogOn } from '@/features/shared/dayOne';
import type { ActCopy, ActLog } from '../acts';
import { NoteField, OldLogClearNote, TypeChips, useNoteGuard } from '@/features/shared/FormParts';

/** The Log a fast / Log giving form; kept by the section so it survives "Which day" and "Add". */
export interface ActDraft {
  /** Set when editing a logged act. */
  id: string | null;
  /** The day it was logged on, before this edit. */
  prevDate: Day | null;
  typeId: string | null;
  typeName: string;
  date: Day;
  notes: string;
  /** "Log another" was chosen on the same-day notice. */
  anotherOnSameDay: boolean;
}

export function emptyActDraft(date: Day, first?: Pick<ListItem, 'id' | 'name'>): ActDraft {
  return { id: null, prevDate: null, typeId: first?.id ?? null, typeName: first?.name ?? '', date, notes: '', anotherOnSameDay: false };
}

/** FC-Fast-same-day: "You logged Monday or Thursday for today. …" */
export function sameDayText(existing: ActLog, now: Date = new Date()): string {
  const when = existing.date === today(now) ? 'today' : longDay(existing.date);
  return `You logged ${existing.typeName} for ${when}. Open it to change it, or log a second fast if you meant to.`;
}

export interface ActSheetProps {
  visible: boolean;
  copy: ActCopy;
  draft: ActDraft;
  onDraft: (d: ActDraft) => void;
  types: ListItem[];
  /** Fasts only: one already logged on the chosen day (not this one). */
  sameDay?: ActLog;
  onOpenSameDay: (log: ActLog) => void;
  onAddType: () => void;
  onChooseDay: () => void;
  onSave: () => void;
  onClear: () => void;
  onClose: () => void;
  onClosed?: () => void;
}

/** FC-Log-fast, FC-Fast-edit, FC-Fast-same-day, FC-Log-giving, FC-Giving-edit. */
export function ActSheet(props: ActSheetProps) {
  const { visible, copy, draft, onDraft, types, sameDay, onOpenSameDay, onAddType, onChooseDay, onSave, onClear, onClose, onClosed } = props;
  const editing = !!draft.id;
  const warn = !editing && !!sameDay && !draft.anotherOnSameDay;
  const note = useNoteGuard();
  return (
    <Sheet
      visible={visible}
      title={editing ? copy.editTitle(draft.typeName, longDay(draft.prevDate ?? draft.date)) : copy.sheetTitle}
      onClose={onClose}
      onClosed={onClosed}
      actions={
        <>
          <Button variant="primary" size="lg" block disabled={!draft.typeId} onPress={() => note.holds(draft.notes) || onSave()}>
            {editing ? 'Save changes' : copy.saveLabel}
          </Button>
          {editing ? (
            <Button variant="quiet" size="lg" block onPress={onClear}>
              Clear this log
            </Button>
          ) : null}
          {editing && !canLogOn(draft.prevDate ?? draft.date) ? <OldLogClearNote /> : null}
        </>
      }
    >
      <TypeChips
        heading={copy.chipsHeading}
        types={types}
        value={draft.typeId}
        onChange={(t) => onDraft({ ...draft, typeId: t.id, typeName: t.name })}
        addLabel="Add"
        onAdd={onAddType}
      />
      <SelectField label="Day" icon="today" value={dayWithToday(draft.date)} onPress={onChooseDay} />
      {warn && sameDay ? (
        <Notice
          title="There’s already a fast on this day"
          actionLabel="Open that one"
          onAction={() => onOpenSameDay(sameDay)}
          secondaryLabel="Log another"
          onSecondary={() => onDraft({ ...draft, anotherOnSameDay: true })}
        >
          {sameDayText(sameDay)}
        </Notice>
      ) : (
        <NoteField ref={note.ref} value={draft.notes} onChangeText={(notes) => onDraft({ ...draft, notes })} placeholder={copy.notePlaceholder} privateLine />
      )}
    </Sheet>
  );
}
