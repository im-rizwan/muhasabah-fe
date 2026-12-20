import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Sheet } from '@/components/ui/Sheet';
import { TextField } from '@/components/ui/TextField';
import type { GrowthListName, ListItem } from '@/api/growth';
import { useOfflineMutation } from '@/sync';
import { SheetLead } from '@/features/shared/FormParts';
import { addGrowthListItem, cleanName, sameName } from './mutations';

export interface AddItemCopy {
  title: string;
  body: string;
  action: string;
}

/**
 * The add sheet of each list, reached from the + chip on a log sheet. PROPOSED:
 * pages 09 and 10 show the chip but not its sheet; the words follow the
 * Worship add sheets (OP-Add-type, DK-Add-type) and LS-Item-duplicate.
 */
export const ADD_ITEM_COPY: Record<GrowthListName, AddItemCopy> = {
  'islamic-study-subjects': { title: 'Add a subject', body: 'Something you study that isn’t on the list.', action: 'Add subject' },
  'study-modes': { title: 'Add a way of studying', body: 'How you learn, if it isn’t on the list.', action: 'Add' },
  'fitness-activities': { title: 'Add an activity', body: 'A way you move that isn’t on the list.', action: 'Add activity' },
  'nutrition-foods': { title: 'Add a food', body: 'Something you eat or drink that isn’t on the list.', action: 'Add food' },
  'fitrah-practices': { title: 'Add a practice', body: 'A practice of the fitrah that isn’t on the list.', action: 'Add practice' },
};

export const NAME_HELPER = '2 to 100 characters';

export interface AddItemSheetProps {
  visible: boolean;
  list: GrowthListName;
  /** What the list shows now: a name already on it is chosen, not added again. */
  existing: ListItem[] | undefined;
  /** The new (or matching) item, to choose in the form underneath. */
  onAdded: (item: Pick<ListItem, 'id' | 'name'>) => void;
  onClose: () => void;
  onClosed?: () => void;
}

/** A short form that adds an item to one of the person's lists, then goes back to the log. */
export function AddItemSheet({ visible, list, existing, onAdded, onClose, onClosed }: AddItemSheetProps) {
  const copy = ADD_ITEM_COPY[list];
  const add = useOfflineMutation(addGrowthListItem);
  const [name, setName] = useState('');
  const [error, setError] = useState<string | undefined>();

  useEffect(() => {
    if (visible) {
      setName('');
      setError(undefined);
    }
  }, [visible]);

  function submit() {
    const trimmed = cleanName(name);
    if (trimmed.length < 2 || trimmed.length > 100) {
      setError(NAME_HELPER);
      return;
    }
    const same = existing?.find((t) => !t.archivedAt && sameName(t.name, trimmed));
    if (same) {
      onAdded({ id: same.id, name: same.name });
      return;
    }
    const { clientId } = add.mutate({ list, name: trimmed });
    onAdded({ id: clientId, name: trimmed });
  }

  return (
    <Sheet
      visible={visible}
      title={copy.title}
      onClose={onClose}
      onClosed={onClosed}
      actions={
        <>
          <Button variant="primary" size="lg" block onPress={submit}>
            {copy.action}
          </Button>
          <Button variant="quiet" size="lg" block onPress={onClose}>
            Cancel
          </Button>
        </>
      }
    >
      <SheetLead>{copy.body}</SheetLead>
      <TextField
        label="Name"
        value={name}
        onChangeText={(t) => {
          setName(t);
          if (error) setError(undefined);
        }}
        helper={error ? undefined : NAME_HELPER}
        error={error}
        maxLength={100}
        autoCapitalize="sentences"
        returnKeyType="done"
        onSubmitEditing={submit}
      />
    </Sheet>
  );
}
