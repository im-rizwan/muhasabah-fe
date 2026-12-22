import { Button } from '@/components/ui/Button';
import { Sheet } from '@/components/ui/Sheet';
import { Stepper } from '@/components/ui/Stepper';
import type { OtherPrayerType } from '@/api/worship';
import { longDay, type Day } from '@/features/shared/dates';
import { CountRow, NoteField, SheetCaption, TypeChips, useNoteGuard } from '@/features/shared/FormParts';

export const RAKAHS_MIN = 1;
export const RAKAHS_MAX = 12;
export const RAKAHS_DEFAULT = 2;

/** What the form holds; kept by the section so it survives a trip to "Add a type". */
export interface OtherPrayerDraft {
  typeId: string | null;
  typeName: string;
  requiresRakahCount: boolean;
  /** null: not counted (a type that doesn't ask, or the optional count not added). */
  rakahs: number | null;
  notes: string;
}

export const EMPTY_OTHER_PRAYER: OtherPrayerDraft = { typeId: null, typeName: '', requiresRakahCount: true, rakahs: null, notes: '' };

/** Choosing a type: a type that asks for rakahs starts at 2; one that doesn't drops the count. */
export function chooseType(draft: OtherPrayerDraft, type: Pick<OtherPrayerType, 'id' | 'name'> & { requiresRakahCount?: boolean }): OtherPrayerDraft {
  const requires = type.requiresRakahCount !== false;
  return {
    ...draft,
    typeId: type.id,
    typeName: type.name,
    requiresRakahCount: requires,
    rakahs: requires ? (draft.rakahs ?? RAKAHS_DEFAULT) : null,
  };
}

export interface OtherPrayerSheetProps {
  visible: boolean;
  day: Day;
  /** Set when editing a logged prayer: the title is its name, the buttons Done and Clear this log. */
  editing: boolean;
  /** Title while editing: the name of the prayer as logged. */
  editingName?: string;
  types: OtherPrayerType[];
  draft: OtherPrayerDraft;
  onDraft: (draft: OtherPrayerDraft) => void;
  onAddType: () => void;
  onSave: () => void;
  onClear: () => void;
  onClose: () => void;
  onClosed?: () => void;
}

/** OP-Log, OP-Log-optional, OP-Edit. */
export function OtherPrayerSheet(props: OtherPrayerSheetProps) {
  const { visible, day, editing, editingName, types, draft, onDraft, onAddType, onSave, onClear, onClose, onClosed } = props;
  const canSave = !!draft.typeId;
  const note = useNoteGuard();

  return (
    <Sheet
      visible={visible}
      title={editing ? (editingName ?? draft.typeName) : 'Log another prayer'}
      onClose={onClose}
      onClosed={onClosed}
      actions={
        <>
          <Button variant="primary" size="lg" block disabled={!canSave} onPress={() => note.holds(draft.notes) || onSave()}>
            {editing ? 'Done' : 'Save'}
          </Button>
          {editing ? (
            <Button variant="quiet" size="lg" block onPress={onClear}>
              Clear this log
            </Button>
          ) : null}
        </>
      }
    >
      <SheetCaption>{longDay(day)}</SheetCaption>
      <TypeChips
        heading="Which prayer"
        types={types}
        value={draft.typeId}
        onChange={(t) => onDraft(chooseType(draft, t))}
        addLabel="Add a type"
        onAdd={onAddType}
      />
      {draft.typeId ? <RakahsRow draft={draft} onDraft={onDraft} /> : null}
      <NoteField ref={note.ref} value={draft.notes} onChangeText={(notes) => onDraft({ ...draft, notes })} placeholder="Anything you want to remember" privateLine />
    </Sheet>
  );
}

function RakahsRow({ draft, onDraft }: { draft: OtherPrayerDraft; onDraft: (d: OtherPrayerDraft) => void }) {
  const counting = draft.rakahs !== null;
  if (!draft.requiresRakahCount && !counting) {
    // OP-Log-optional: a prayer not counted in rakahs can still take a count
    return (
      <CountRow label="Rakahs (optional)">
        <Button variant="quiet" size="sm" icon="plus" accessibilityLabel="Add rakahs" onPress={() => onDraft({ ...draft, rakahs: RAKAHS_DEFAULT })}>
          Add
        </Button>
      </CountRow>
    );
  }
  return (
    <CountRow label={draft.requiresRakahCount ? 'Rakahs' : 'Rakahs (optional)'} caption={`${RAKAHS_MIN} to ${RAKAHS_MAX}`}>
      <Stepper
        label="Rakahs"
        value={draft.rakahs ?? RAKAHS_DEFAULT}
        onChange={(rakahs) => onDraft({ ...draft, rakahs })}
        min={RAKAHS_MIN}
        max={RAKAHS_MAX}
        unit="rakah"
        unitPlural="rakahs"
      />
    </CountRow>
  );
}
