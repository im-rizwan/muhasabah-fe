import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';
import { Sheet } from '@/components/ui/Sheet';
import { Switch } from '@/components/ui/Switch';
import { Text } from '@/components/ui/Text';
import { TextField } from '@/components/ui/TextField';
import type { CustomItem } from '@/api/lists';
import { NAME_HELPER, NAME_MAX, cleanName, inLogsLine, nameProblem, type ListConfig } from '../logic';

export interface ItemSheetProps {
  visible: boolean;
  config: ListConfig;
  /** null: adding one (LS-Item-duplicate's sheet); otherwise the one opened (LS-Item-edit, LS-Item-in-use). */
  item: CustomItem | null;
  /** The whole list, archived included: a name already there is caught before sending. */
  items: CustomItem[] | undefined;
  onAdd: (name: string, requiresRakahCount?: boolean) => void;
  onSave: (name: string, requiresRakahCount?: boolean) => void;
  /** An archived one of theirs with the same name comes back instead of a new one. */
  onRestore: (item: CustomItem) => void;
  onRemove: () => void;
  onArchive: () => void;
  onClose: () => void;
  onClosed?: () => void;
}

export const UNUSED_CAPTION = 'Not used in any log yet, so it can be removed.';
export const IN_USE_TITLE = 'This one stays while it’s in your logs';
const RAKAHS = 'Ask how many rakahs';
const RAKAHS_HELP = 'Turn off for a prayer you don’t count in rakahs.';

/** Adding an item, or one of theirs opened: rename it, remove it when no log uses it, archive it when one does. */
export function ItemSheet({ visible, config, item, items, onAdd, onSave, onRestore, onRemove, onArchive, onClose, onClosed }: ItemSheetProps) {
  const [name, setName] = useState('');
  const [rakahs, setRakahs] = useState(true);
  const [error, setError] = useState<string | undefined>();
  const [archived, setArchived] = useState<CustomItem | null>(null);
  const isPrayer = config.list === 'other-prayer-types';
  const used = item?.usageCount ?? 0;

  useEffect(() => {
    if (visible) {
      setName(item?.name ?? '');
      setRakahs(item?.requiresRakahCount ?? true);
      setError(undefined);
      setArchived(null);
    }
  }, [visible, item]);

  function submit() {
    const problem = nameProblem(name, items, item?.id);
    if (problem?.kind === 'archived') return setArchived(problem.item);
    if (problem) return setError(problem.message);
    const clean = cleanName(name);
    if (item) onSave(clean, isPrayer ? rakahs : undefined);
    else onAdd(clean, isPrayer ? rakahs : undefined);
  }

  return (
    <Sheet
      visible={visible}
      title={item ? item.name : config.addLabel}
      onClose={onClose}
      onClosed={onClosed}
      actions={
        <>
          <Button variant="primary" size="lg" block onPress={submit}>
            {item ? 'Save' : 'Add'}
          </Button>
          {item ? (
            // danger-quiet in the design; the Button has no such variant yet
            <Button variant="quiet" size="lg" block onPress={used ? onArchive : onRemove}>
              {used ? 'Archive' : 'Remove'}
            </Button>
          ) : null}
        </>
      }
    >
      <TextField
        label="Name"
        value={name}
        onChangeText={(t) => {
          setName(t);
          if (error) setError(undefined);
          if (archived) setArchived(null);
        }}
        helper={error ? undefined : NAME_HELPER}
        error={error}
        maxLength={NAME_MAX}
        autoCapitalize="sentences"
        returnKeyType="done"
        onSubmitEditing={submit}
      />
      {isPrayer ? <Switch label={RAKAHS} description={RAKAHS_HELP} checked={rakahs} onChange={setRakahs} /> : null}
      {archived ? (
        // PROPOSED: retyping one they archived offers it back
        <Notice title="You archived this one earlier" actionLabel="Bring it back" onAction={() => onRestore(archived)}>
          Bring it back to choose it when you log again. Its old logs still have it.
        </Notice>
      ) : null}
      {item ? (
        used ? (
          <Notice title={IN_USE_TITLE}>
            {/* PROPOSED: the design's words, and Archive (an item in use is archived, not deleted) */}
            {`${inLogsLine(used, config.logNoun)} You can still rename it, and the logs will show the new name. Archive it to take it out of your choices; the logs keep it.`}
          </Notice>
        ) : (
          <Text variant="caption" color="inkMuted">
            {UNUSED_CAPTION}
          </Text>
        )
      ) : null}
    </Sheet>
  );
}

export interface RestoreItemSheetProps {
  visible: boolean;
  item: CustomItem | null;
  noun: string;
  onRestore: () => void;
  onClose: () => void;
  onClosed?: () => void;
}

/** PROPOSED: one they archived, opened from Archived: Bring it back. */
export function RestoreItemSheet({ visible, item, noun, onRestore, onClose, onClosed }: RestoreItemSheetProps) {
  const used = item?.usageCount ?? 0;
  return (
    <Sheet
      visible={visible}
      title={item?.name ?? ''}
      onClose={onClose}
      onClosed={onClosed}
      actions={
        <Button variant="primary" size="lg" block onPress={onRestore}>
          Bring it back
        </Button>
      }
    >
      <Text color="inkMuted">
        {`You archived this one, so it isn’t offered when you log. ${used ? `${inLogsLine(used, noun)} ` : ''}Bring it back to choose it again.`}
      </Text>
    </Sheet>
  );
}
