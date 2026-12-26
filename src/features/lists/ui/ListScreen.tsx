import { useMemo, useState } from 'react';
import { View } from 'react-native';
import { SettingsScreen } from '@/components/layout/SettingsScreen';
import { Button } from '@/components/ui/Button';
import { ListGroup, ListRow } from '@/components/ui/ListGroup';
import { Text } from '@/components/ui/Text';
import type { CustomItem, ListName } from '@/api/lists';
import { LoadError } from '@/features/shared/LoadError';
import { SectionSkeleton } from '@/features/shared/SectionSkeleton';
import { retryLoad, sectionLoad } from '@/features/shared/sectionLoad';
import { useDelayed } from '@/features/shared/useDelayed';
import { useServerIds } from '@/features/growth/shared/useServerIds';
import { useSheetFlow } from '@/features/shared/useSheetFlow';
import { goBackOr, SETTINGS_HREF } from '@/features/navigation';
import { useOfflineMutation } from '@/sync';
import { makeStyles } from '@/theme';
import { configOf, splitList, usedLine } from '../logic';
import { addItem, archiveItem, removeItem, renameItem, unarchiveItem } from '../mutations';
import { useList } from '../queries';
import { ItemSheet, RestoreItemSheet } from './ItemSheets';
import { TAP } from '@/utils/pointer';

export const YOUR_LISTS_HREF = '/settings/lists' as const;
export const listHref = (list: ListName) => `/settings/lists/${list}` as const;
/** Settings (ST-Settings), where Your lists and Places you pray are opened from. */
export const SETTINGS_FALLBACK = SETTINGS_HREF;

const BUILT_IN_FOOTER = 'Built-in items can’t be renamed or removed.';
const YOURS_FOOTER = `${TAP} one of yours to rename or remove it.`;

export interface ListScreenProps {
  list: ListName;
  /** Reached straight from Settings (LS-List-places' back link reads Settings). */
  fromSettings?: boolean;
}

/**
 * One of the lists (LS-List-dhikr, LS-List-places): built-in items with a
 * lock, theirs to rename or remove, and an Add button. An item a log uses
 * can be renamed and archived, not removed (LS-Item-in-use). PROPOSED:
 * archived items show under Archived, where they can be brought back.
 */
export function ListScreen({ list, fromSettings }: ListScreenProps) {
  const styles = useStyles();
  const config = configOf(list);
  const query = useList(list);
  const flow = useSheetFlow<'item' | 'restore'>();
  const resolve = useServerIds();
  const [opened, setOpened] = useState<CustomItem | null>(null);

  const add = useOfflineMutation(addItem);
  const rename = useOfflineMutation(renameItem);
  const remove = useOfflineMutation(removeItem);
  const archive = useOfflineMutation(archiveItem);
  const unarchive = useOfflineMutation(unarchiveItem);

  const { builtIn, yours, archived } = useMemo(() => splitList(query.data), [query.data]);
  const { pending, error } = sectionLoad([query]);
  const showSkeleton = useDelayed(pending);
  const backLabel = fromSettings ? 'Settings' : 'Choices when you log';
  const back = () => goBackOr(fromSettings ? SETTINGS_FALLBACK : YOUR_LISTS_HREF);

  function open(item: CustomItem | null) {
    setOpened(item);
    flow.show(item?.archivedAt ? 'restore' : 'item');
  }

  function onAdd(name: string, requiresRakahCount?: boolean) {
    flow.close();
    const { clientId } = add.mutate(
      { list, name, requiresRakahCount },
      { toast: { message: `“${name}” added`, action: 'Undo', onAction: () => remove.mutate({ list, id: clientId }, { toast: null }) } }
    );
  }

  function onSave(name: string, requiresRakahCount?: boolean) {
    flow.close();
    if (!opened) return;
    const before = opened;
    const changedRakahs = requiresRakahCount !== undefined && requiresRakahCount !== (before.requiresRakahCount ?? true);
    if (name === before.name && !changedRakahs) return;
    const id = resolve(before.id);
    rename.mutate(
      { list, id, name, requiresRakahCount: changedRakahs ? requiresRakahCount : undefined },
      {
        toast: {
          message: 'Changes saved',
          keepUndo: true, // an edit keeps its Undo offline (PROPOSED)
          action: 'Undo',
          onAction: () => rename.mutate({ list, id, name: before.name, requiresRakahCount: changedRakahs ? before.requiresRakahCount : undefined }, { toast: null }),
        },
      }
    );
  }

  function onRemove() {
    flow.close();
    if (!opened) return;
    const { name, requiresRakahCount } = opened;
    // LS-Item-removed: Undo adds it again
    remove.mutate(
      { list, id: resolve(opened.id) },
      { toast: { message: `Removed “${name}”`, action: 'Undo', onAction: () => add.mutate({ list, name, requiresRakahCount }, { toast: null }) } }
    );
  }

  function onArchive() {
    flow.close();
    if (!opened) return;
    const id = resolve(opened.id);
    const item = { ...opened, id };
    archive.mutate(
      { list, id, at: new Date().toISOString() },
      { toast: { message: `“${opened.name}” archived`, keepUndo: true, action: 'Undo', onAction: () => unarchive.mutate({ list, item }, { toast: null }) } }
    );
  }

  function onRestore(item: CustomItem) {
    flow.close();
    unarchive.mutate({ list, item: { ...item, id: resolve(item.id) } }, { toast: { message: `“${item.name}” is back` } });
  }

  const addButton = (
    <Button variant="secondary" size="lg" icon="plus" block onPress={() => open(null)}>
      {config.addLabel}
    </Button>
  );

  const sheets = (
    <>
      <ItemSheet
        visible={flow.is('item')}
        config={config}
        item={opened}
        items={query.data}
        onAdd={onAdd}
        onSave={onSave}
        onRestore={onRestore}
        onRemove={onRemove}
        onArchive={onArchive}
        onClose={flow.close}
        onClosed={flow.onClosed}
      />
      <RestoreItemSheet
        visible={flow.is('restore')}
        item={opened}
        noun={config.logNoun}
        onRestore={() => opened && onRestore(opened)}
        onClose={flow.close}
        onClosed={flow.onClosed}
      />
    </>
  );

  if (error) {
    return (
      <SettingsScreen backLabel={backLabel} onBack={back} title={config.title}>
        <LoadError what="this list" error={error} onRetry={() => retryLoad([query])} />
      </SettingsScreen>
    );
  }
  if (pending) {
    return (
      <SettingsScreen backLabel={backLabel} onBack={back} title={config.title}>
        {showSkeleton ? <SectionSkeleton rows={6} /> : null}
      </SettingsScreen>
    );
  }

  return (
    <SettingsScreen backLabel={backLabel} onBack={back} title={config.title}>
      {builtIn.length ? (
        <View style={styles.block}>
          <ListGroup title="Built in" footer={list === 'prayer-locations' ? undefined : BUILT_IN_FOOTER}>
            {builtIn.map((i) => (
              <ListRow key={i.id} icon="lock" title={i.name} />
            ))}
          </ListGroup>
        </View>
      ) : null}
      {yours.length ? (
        <View style={styles.block}>
          <ListGroup title="Yours" footer={YOURS_FOOTER}>
            {yours.map((i) => (
              <ListRow key={i.id} icon={config.icon} title={i.name} subtitle={usedLine(i.usageCount)} chevron onPress={() => open(i)} />
            ))}
          </ListGroup>
        </View>
      ) : (
        <View style={styles.none}>
          <Text variant="label">Yours</Text>
          <Text color="inkMuted">Nothing of yours yet. Add your own wording and it’s there to choose when you log.</Text>
        </View>
      )}
      {addButton}
      {archived.length ? (
        <View style={styles.block}>
          <ListGroup title="Archived" footer={`Kept on the logs that have them. ${TAP} one to bring it back.`}>
            {archived.map((i) => (
              <ListRow key={i.id} icon={config.icon} title={i.name} subtitle={usedLine(i.usageCount)} chevron onPress={() => open(i)} />
            ))}
          </ListGroup>
        </View>
      ) : null}
      {sheets}
    </SettingsScreen>
  );
}

const useStyles = makeStyles((t) => ({
  block: { alignSelf: 'stretch' },
  // Lined up with a ListGroup's title
  none: { gap: t.space[1], paddingHorizontal: t.space[4] },
}));
