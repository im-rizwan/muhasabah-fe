import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Sheet } from '@/components/ui/Sheet';
import { Switch } from '@/components/ui/Switch';
import { TextField } from '@/components/ui/TextField';
import type { ListItem, ListName } from '@/api/worship';
import { useOfflineMutation } from '@/sync';
import { addListItem } from '../mutations';
import { SheetLead } from '@/features/shared/FormParts';

export interface AddTypeCopy {
  title: string;
  body: string;
  action: string;
}

/** The copy of each list's add sheet (OP-Add-type, DK-Add-type; fasts and giving are PROPOSED). */
export const ADD_TYPE_COPY: Record<ListName, AddTypeCopy> = {
  'other-prayer-types': { title: 'Add a type of prayer', body: 'For a prayer you pray often that isn’t on the list.', action: 'Add type' },
  'dhikr-types': { title: 'Add a dhikr', body: 'A phrase you return to often. It joins your list for counting.', action: 'Add dhikr' },
  'fasting-types': { title: 'Add a fast', body: 'A fast you keep that isn’t on the list.', action: 'Add fast' },
  'charity-types': { title: 'Add a kind of giving', body: 'A way you give that isn’t on the list.', action: 'Add' },
};

export const NAME_HELPER = '2 to 100 characters';

export interface AddedType {
  id: string;
  name: string;
  requiresRakahCount?: boolean;
}

export interface AddTypeSheetProps {
  visible: boolean;
  list: ListName;
  /** What the list shows now: a name already on it is chosen, not added again. */
  existing: ListItem[] | undefined;
  /** The new (or matching) type, to choose in the form underneath. */
  onAdded: (type: AddedType) => void;
  onClose: () => void;
  onClosed?: () => void;
}

/** A short form that adds a type to one of the person's lists, then goes back to the log. */
export function AddTypeSheet({ visible, list, existing, onAdded, onClose, onClosed }: AddTypeSheetProps) {
  const copy = ADD_TYPE_COPY[list];
  const add = useOfflineMutation(addListItem);
  const [name, setName] = useState('');
  const [askRakahs, setAskRakahs] = useState(true);
  const [error, setError] = useState<string | undefined>();

  useEffect(() => {
    if (visible) {
      setName('');
      setAskRakahs(true);
      setError(undefined);
    }
  }, [visible]);

  function submit() {
    const trimmed = name.trim().replace(/\s+/g, ' ');
    if (trimmed.length < 2 || trimmed.length > 100) {
      setError(NAME_HELPER);
      return;
    }
    const same = existing?.find((t) => !t.archivedAt && t.name.trim().toLowerCase() === trimmed.toLowerCase());
    if (same) {
      onAdded({ id: same.id, name: same.name, requiresRakahCount: (same as { requiresRakahCount?: boolean }).requiresRakahCount });
      return;
    }
    const isPrayer = list === 'other-prayer-types';
    const { clientId } = add.mutate({ list, name: trimmed, ...(isPrayer ? { requiresRakahCount: askRakahs } : {}) });
    onAdded({ id: clientId, name: trimmed, ...(isPrayer ? { requiresRakahCount: askRakahs } : {}) });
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
      {list === 'other-prayer-types' ? (
        <Switch label="Ask how many rakahs" description="Turn off for a prayer you don’t count in rakahs." checked={askRakahs} onChange={setAskRakahs} />
      ) : null}
    </Sheet>
  );
}
